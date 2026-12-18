import 'dotenv/config';
import axios from 'axios';

import TokenSchema from '../../models/TokenSchema.js';
import SettingService from '../setting/setting.service.js';

const baseURL = 'https://api.igdb.com/v4';
const DEFAULT_IGDB_IMAGE_TEMPLATE = 'https://images.igdb.com/igdb/image/upload/${size}/${hash}.jpg';
const TOKEN_REFRESH_MARGIN_SECONDS = 60;
const ALLOWED_IMAGE_SIZES = new Set([
    't_thumb',
    't_cover_small',
    't_cover_big',
    't_cover_big_2x',
    't_720p',
    't_1080p',
    't_screenshot_med',
    't_screenshot_big',
    't_original'
]);

async function authenticateWithTwitch() {
    try {
        const token = await TokenSchema.findOne({ provider: 'TWITCH' });

        if (token?.authorization?.access_token && token?.authorization?.expires_in && token?.updated_at) {
            const tokenTimeSec = Math.floor(new Date(token.updated_at).getTime() / 1000);
            const currentTimeSec = Math.floor(Date.now() / 1000);

            if (currentTimeSec + TOKEN_REFRESH_MARGIN_SECONDS < tokenTimeSec + token.authorization.expires_in) {
                return token.authorization;
            }
        }

        const twitchBody = new URLSearchParams();
        twitchBody.append('client_id', process.env.TWITCH_CLIENT_ID);
        twitchBody.append('client_secret', process.env.TWITCH_SECRET);
        twitchBody.append('grant_type', 'client_credentials');

        const response = await axios.post('https://id.twitch.tv/oauth2/token', twitchBody, {
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded'
            }
        });

        await TokenSchema.findOneAndUpdate(
            { provider: 'TWITCH' },
            { authorization: response.data, updated_at: new Date() },
            { upsert: true, new: true }
        );

        return response.data;
    } catch (error) {
        console.error('Error authenticating with Twitch:', error.response ? error.response.data : error.message);
        throw error;
    }
}

function formatImageUrl(template, imageId, size = 't_cover_big') {
    if (!imageId) return null;

    if (!template) {
        return `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg`;
    }

    let url = template.replace('${hash}', imageId);
    if (url.includes('${size}')) {
        url = url.replace('${size}', size);
    }
    return url;
}

async function getImageTemplate() {
    const settingUrl = await SettingService.getSetting('IGDB_IMAGE_URL');
    return settingUrl || DEFAULT_IGDB_IMAGE_TEMPLATE;
}

function normalizeIgdbGame(game, imageTemplate, coverSize = 't_cover_big') {
    const artworks = Array.isArray(game.artworks)
        ? game.artworks
            .filter((x) => x?.image_id)
            .map((x) => ({
                id: x.id,
                image_id: x.image_id,
                artwork_type: x.artwork_type ?? null,
                url: formatImageUrl(imageTemplate, x.image_id, 't_720p')
            }))
        : [];

    const screenshots = Array.isArray(game.screenshots)
        ? game.screenshots
            .filter((x) => x?.image_id)
            .map((x) => ({
                id: x.id,
                image_id: x.image_id,
                url: formatImageUrl(imageTemplate, x.image_id, 't_720p')
            }))
        : [];

    const coverUrl = game.cover?.image_id
        ? formatImageUrl(imageTemplate, game.cover.image_id, coverSize)
        : (artworks[0]?.url ?? screenshots[0]?.url ?? null);

    return {
        id: game.id,
        igdb_id: game.id,
        name: game.name,
        first_release_date: game.first_release_date ?? null,
        platforms: Array.isArray(game.platforms) ? game.platforms : [],
        coverUrl,
        artworks,
        screenshots
    };
}

async function queryIgdbGames(query, accessToken, attempt = 0) {
    try {
        const response = await axios.post(baseURL + '/games', query, {
            headers: {
                'Client-ID': process.env.TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'text/plain',
                'Accept': 'application/json'
            }
        });

        return Array.isArray(response.data) ? response.data : [];
    } catch (error) {
        if (error.response?.status === 429 && attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
            return queryIgdbGames(query, accessToken, attempt + 1);
        }
        throw error;
    }
}

function buildSearchCandidates(gameName) {
    const raw = String(gameName || '').trim();
    if (!raw) return [];

    const candidates = [raw];
    const cleaned = raw
        .replace(/[™®©]/g, '')
        .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (cleaned && !candidates.includes(cleaned)) {
        candidates.push(cleaned);
    }

    const beforeSeparator = cleaned.split(/\s*[:\-–—]\s*/)[0]?.trim();
    if (beforeSeparator && beforeSeparator.length >= 3 && !candidates.includes(beforeSeparator)) {
        candidates.push(beforeSeparator);
    }

    return candidates.map((c) => c.replace(/"/g, '\\"'));
}

const searchMainGame = async (gameName, options = {}) => {
    try {
        const authData = await authenticateWithTwitch();
        const candidates = buildSearchCandidates(gameName);
        if (candidates.length === 0) return [];

        const rawLimit = Number(options.limit);
        const safeLimit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 10;
        const coverSize = options.size || 't_cover_big';

        const fieldsClause = 'fields id, name, first_release_date, cover.image_id, artworks.image_id, artworks.artwork_type, screenshots.image_id, platforms.abbreviation;';

        let games = [];
        for (const candidate of candidates) {
            games = await queryIgdbGames(
                `search "${candidate}";
                ${fieldsClause}
                where version_parent = null;
                limit ${safeLimit};`,
                authData.access_token
            );
            if (games.length > 0) break;

            // Fallback: remasters, ports e edições específicas podem ter version_parent preenchido na IGDB
            games = await queryIgdbGames(
                `search "${candidate}";
                ${fieldsClause}
                limit ${safeLimit};`,
                authData.access_token
            );
            if (games.length > 0) break;
        }

        // Fallback final: busca por substring case-insensitive quando a indexação de `search` não encontra
        if (games.length === 0) {
            const primary = candidates[candidates.length - 1];
            games = await queryIgdbGames(
                `${fieldsClause}
                where name ~ *"${primary}"*;
                limit ${safeLimit};`,
                authData.access_token
            );
        }

        const imageTemplate = await getImageTemplate();

        return games.map((game) => normalizeIgdbGame(game, imageTemplate, coverSize));
    } catch (error) {
        console.error('Error fetching game from IGDB:', error.response ? error.response.data : error.message);
        throw error;
    }
};

const getGameImagesById = async (igdbId, coverSize = 't_cover_big') => {
    try {
        const numericId = Number(igdbId);
        if (!Number.isInteger(numericId) || numericId <= 0) {
            throw new Error('ID da IGDB inválido');
        }

        const authData = await authenticateWithTwitch();
        const query = `fields id, name, first_release_date, cover.image_id, artworks.image_id, artworks.artwork_type, screenshots.image_id, platforms.abbreviation;
            where id = ${numericId};
            limit 1;`;

        const response = await axios.post(baseURL + '/games', query, {
            headers: {
                'Client-ID': process.env.TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${authData.access_token}`,
                'Content-Type': 'text/plain',
                'Accept': 'application/json'
            }
        });

        const games = Array.isArray(response.data) ? response.data : [];
        if (games.length === 0) {
            return null;
        }

        const imageTemplate = await getImageTemplate();
        return normalizeIgdbGame(games[0], imageTemplate, coverSize);
    } catch (error) {
        console.error('Error fetching game images from IGDB:', error.response ? error.response.data : error.message);
        throw error;
    }
};

const getGamePlayTime = async (gameId) => {
    try {
        const authData = await authenticateWithTwitch();
        const query = `fields *; where game_id = ${Number(gameId)};`;

        const response = await axios.post(baseURL + '/game_time_to_beats', query, {
            headers: {
                'Client-ID': process.env.TWITCH_CLIENT_ID,
                'Authorization': `Bearer ${authData.access_token}`,
                'Content-Type': 'text/plain',
                'Accept': 'application/json'
            }
        });

        return response.data;
    } catch (error) {
        console.error('Error fetching game play time from IGDB:', error.response ? error.response.data : error.message);
        throw error;
    }
};

export {
    ALLOWED_IMAGE_SIZES,
    searchMainGame,
    getGameImagesById,
    getGamePlayTime,
}
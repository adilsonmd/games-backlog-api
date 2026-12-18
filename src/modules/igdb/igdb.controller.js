import axios from 'axios';
import GameSchema from '../../models/GameSchema.js';
import { ALLOWED_IMAGE_SIZES, searchMainGame, getGameImagesById, getGamePlayTime } from './igdb.service.js';

const searchGame = async (req, res) => {
    try {
        const gameTitle = req.query.titulo?.trim();
        const limit = req.query.limit;
        const size = req.query.size;

        if (!gameTitle) {
            return res.status(400).json({ erro: "Parâmetro 'titulo' é obrigatório." });
        }

        const igdbGames = await searchMainGame(gameTitle, { limit, size });

        if (!igdbGames || igdbGames.length === 0) {
            return res.status(404).json({ erro: "Jogo não encontrado na IGDB." });
        }

        res.status(200).json({ status: 'success', data: igdbGames });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao buscar jogo. " + error.message });
    }
};

const getGameImages = async (req, res) => {
    try {
        const igdbId = req.params.id;
        const size = req.query.size;

        const gameImages = await getGameImagesById(igdbId, size);

        if (!gameImages) {
            return res.status(404).json({ erro: "Jogo não encontrado na IGDB." });
        }

        res.status(200).json({ status: 'success', data: gameImages });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao buscar imagens do jogo. " + error.message });
    }
};

const getPlayTimes = async (req, res) => {
    try {
        const gameId = req.params.id;
        const playTimes = await getGamePlayTime(gameId);
        res.status(200).json(playTimes);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao buscar tempo de jogo. " + error.message });
    }
};

const resolveGameCover = async (req, res) => {
    try {
        const game = await GameSchema.findById(req.params.id);
        if (!game) {
            return res.status(404).json({ erro: "Jogo não encontrado." });
        }

        const forceRefresh = req.query.force === 'true' || req.body?.force === true;

        if (game.urlImagem && !forceRefresh) {
            return res.status(200).json({
                status: 'success',
                data: { urlImagem: game.urlImagem, igdb_id: game.igdb_id ?? null }
            });
        }

        let igdbResult = null;
        if (game.igdb_id) {
            igdbResult = await getGameImagesById(game.igdb_id);
        }
        if (!igdbResult?.coverUrl && game.titulo) {
            const results = await searchMainGame(game.titulo, { limit: 5 });
            const normalizedTitle = game.titulo.trim().toLowerCase();
            igdbResult =
                results.find((g) => g.name?.trim().toLowerCase() === normalizedTitle && g.coverUrl) ||
                results.find((g) => g.coverUrl) ||
                results[0] ||
                null;
        }

        if (!igdbResult?.coverUrl) {
            console.warn(`[IGDB] Nenhuma capa encontrada para jogo ${game._id} ("${game.titulo}")`);
            return res.status(200).json({
                status: 'success',
                data: { urlImagem: null, igdb_id: igdbResult?.igdb_id ?? game.igdb_id ?? null }
            });
        }

        game.urlImagem = igdbResult.coverUrl;
        if (!game.igdb_id && igdbResult.igdb_id) {
            game.igdb_id = igdbResult.igdb_id;
        }
        await game.save();

        res.status(200).json({
            status: 'success',
            data: { urlImagem: game.urlImagem, igdb_id: game.igdb_id }
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao resolver capa na IGDB. " + error.message });
    }
};

const proxyIgdbImage = async (req, res) => {
    try {
        const { size, imageId } = req.params;
        if (!ALLOWED_IMAGE_SIZES.has(size) || !/^[a-zA-Z0-9_-]+$/.test(imageId)) {
            return res.status(400).json({ erro: "Parâmetros de imagem inválidos." });
        }

        const imageUrl = `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg`;
        const upstream = await axios.get(imageUrl, { responseType: 'stream', timeout: 10000 });

        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('Content-Type', upstream.headers['content-type'] || 'image/jpeg');
        upstream.data.pipe(res);
    } catch (error) {
        const status = error.response?.status === 404 ? 404 : 502;
        res.status(status).json({ erro: "Erro ao carregar imagem da IGDB." });
    }
};

export default {
    searchGame,
    getGameImages,
    resolveGameCover,
    proxyIgdbImage,
    getPlayTimes
};

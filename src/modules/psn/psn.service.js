import {
    exchangeNpssoForAccessCode,
    exchangeAccessCodeForAuthTokens,
    exchangeRefreshTokenForAuthTokens,
    getBasicPresence,
    makeUniversalSearch,
    getRecentlyPlayedGames,
    getProfileFromUserName,
    getProfileFromAccountId,
    getPurchasedGames
} from 'psn-api';

import 'dotenv/config';

import { query } from '../../config/DbClient.js';

async function getValidToken() {
    // Busca "cache" do token no PostgreSQL
    const tokenRes = await query(`SELECT "authorization" FROM tokens WHERE provider = $1 LIMIT 1`, ['PSN']);
    const tokenDoc = tokenRes.rows.length > 0 ? { authorization: tokenRes.rows[0].authorization } : null;

    if (tokenDoc && tokenDoc.authorization) {

        // Se o token ainda é válido:
        if (new Date(tokenDoc.authorization.expiresIn) > new Date()) {
            return tokenDoc.authorization;
        }
        // Se o token tem refreshToken preenchido:
        else if (tokenDoc?.authorization?.refreshToken !== null) {
            const refreshedAuth = await exchangeRefreshTokenForAuthTokens(tokenDoc.authorization.refreshToken);

            await query(`
                INSERT INTO tokens (provider, "authorization", updated_at)
                VALUES ('PSN', $1, NOW())
                ON CONFLICT (provider) DO UPDATE SET "authorization" = EXCLUDED."authorization", updated_at = NOW()
            `, [JSON.stringify(refreshedAuth)]);

            return refreshedAuth;
        }
    }

    // Autenticação padrão
    const NPSSO = process.env.NPSSO;
    const accessCode = await exchangeNpssoForAccessCode(NPSSO);
    const authorization = await exchangeAccessCodeForAuthTokens(accessCode);

    await query(`
        INSERT INTO tokens (provider, "authorization", updated_at)
        VALUES ('PSN', $1, NOW())
        ON CONFLICT (provider) DO UPDATE SET "authorization" = EXCLUDED."authorization", updated_at = NOW()
    `, [JSON.stringify(authorization)]);

    return authorization;
}

async function UniversalSearch(searchTerm) {
    try {
        const authorization = await getValidToken();
        const response = await makeUniversalSearch(authorization, searchTerm, 'SocialAllAccounts');
        return response;
    } catch (error) {
        console.error("Erro ao buscar dados da PSN:", error.message);
        console.error(error);
        throw new Error("Falha na comunicação com a API PSN.");
    }
}

async function getPlayerFromAccountId(accountId = 'me') {
    try {
        const authorization = await getValidToken();
        const response = await getProfileFromAccountId(authorization, accountId);
        return response;
    } catch (error) {
        console.error("Erro ao buscar User stats for game da PSN:", error.message);
        throw new Error("Falha na comunicação com a API PSN.");
    }
}

async function getPlayerPresence(accountId = 'me') {
    try {
        const authorization = await getValidToken();
        const response = await getBasicPresence(authorization, accountId);
        return response;
    } catch (error) {
        console.error("Erro ao buscar User stats for game da PSN:", error.message);
        throw new Error("Falha na comunicação com a API PSN.");
    }
}

async function getPlayerByUsername(username = 'dilsu_md') {
    try {
        const authorization = await getValidToken();
        const response = await getProfileFromUserName(authorization, username);
        return response;
    } catch (error) {
        console.log("Erro ao obter usuario. ", error);
    }
}

async function getRecentGames(limit, categories) {
    try {
        const authorization = await getValidToken();

        const response = await getRecentlyPlayedGames(authorization, {
            limit: limit ?? 10,
            categories: categories ?? ['ps5_native_game']
        });

        return response;
    } catch (error) {
        console.log("Erro ao obter jogos recentes. ", error);
    }
}

async function getOwnedGames(limit = 25, page = 0, sortBy = 'ACTIVE_DATE', sortDirection = 'desc') {
    try {
        const authorization = await getValidToken();

        const response = await getPurchasedGames(authorization, { size: limit, start: page * limit, sortBy: sortBy, sortDirection: sortDirection });

        return response;
    } catch (error) {
        console.log("Erro ao obter jogos adquiridos. ", error);
    }
}

export default {
    UniversalSearch,
    getPlayerFromAccountId,
    getPlayerPresence,
    getPlayerByUsername,
    getRecentGames,
    getOwnedGames
};

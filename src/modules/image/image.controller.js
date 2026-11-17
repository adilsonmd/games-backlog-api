import { query } from '../../config/DbClient.js';

const getImagesForGame = async (req, res) => {
    try {
        const gameId = req.params.id;

        const resDb = await query(`
            SELECT i.* FROM images i
            JOIN games g ON g.id = i.game_id
            WHERE g.id::text = $1 OR g.mongo_id = $1
            ORDER BY i.created_at ASC
        `, [gameId]);

        const images = resDb.rows.map(r => ({
            _id: r.id,
            id: r.id,
            gameId: r.game_id,
            url: r.url,
            isCover: r.is_cover,
            is_cover: r.is_cover
        }));

        res.status(200).json(images);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar imagens do jogo. " + error.message });
    }
};

const create = async (req, res) => {
    try {
        const { gameId, url, isCover } = req.body;

        const gRes = await query(`SELECT id FROM games WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [gameId]);
        if (gRes.rows.length === 0) {
            return res.status(404).json({ erro: "Jogo não encontrado para associar imagem." });
        }
        const realGameId = gRes.rows[0].id;

        const ins = await query(`
            INSERT INTO images (game_id, url, is_cover, created_at)
            VALUES ($1, $2, $3, NOW())
            RETURNING *
        `, [realGameId, url, !!isCover]);

        const r = ins.rows[0];
        res.status(201).json({
            _id: r.id,
            id: r.id,
            gameId: r.game_id,
            url: r.url,
            isCover: r.is_cover
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar imagem. " + error.message });
    }
};

const remove = async (req, res) => {
    try {
        const id = req.params.id;

        const delRes = await query(`
            DELETE FROM images
            WHERE id::text = $1 OR mongo_id = $1
            RETURNING id
        `, [id]);

        if (delRes.rows.length === 0) {
            return res.status(404).json({ erro: "Imagem não encontrada" });
        }
        res.status(200).json({ mensagem: "Imagem removida com sucesso" });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao remover imagem. " + error.message });
    }
};

export default {
    getImagesForGame,
    create,
    remove
};

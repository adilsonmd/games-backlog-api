import { query } from '../../config/DbClient.js';

const getComentario = async (req, res) => {
    try {
        const gameId = req.params.gameId;

        const resDb = await query(`
            SELECT c.* FROM comentarios c
            JOIN games g ON g.id = c.game_id
            WHERE g.id::text = $1 OR g.mongo_id = $1
            ORDER BY c.data_criacao DESC
        `, [gameId]);

        const comentarios = resDb.rows.map(r => ({
            _id: r.id,
            id: r.id,
            gameId: r.game_id,
            texto: r.texto,
            dataCriacao: r.data_criacao,
            createdAt: r.data_criacao
        }));

        res.status(200).json(comentarios);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar comentários do jogo. " + error.message });
    }
};

const create = async (req, res) => {
    try {
        const { gameId, texto } = req.body;

        const gRes = await query(`SELECT id FROM games WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [gameId]);
        if (gRes.rows.length === 0) {
            return res.status(404).json({ erro: "Jogo não encontrado para associar comentário." });
        }
        const realGameId = gRes.rows[0].id;

        const ins = await query(`
            INSERT INTO comentarios (game_id, texto, data_criacao)
            VALUES ($1, $2, NOW())
            RETURNING *
        `, [realGameId, texto]);

        const r = ins.rows[0];
        res.status(201).json({
            _id: r.id,
            id: r.id,
            gameId: r.game_id,
            texto: r.texto,
            dataCriacao: r.data_criacao
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar comentário. " + error.message });
    }
};

const update = async (req, res) => {
    try {
        const id = req?.query?.id;
        const { texto } = req.body;

        if (id) {
            const upd = await query(`
                UPDATE comentarios
                SET texto = $1
                WHERE id::text = $2 OR mongo_id = $2
                RETURNING *
            `, [texto, id]);

            if (upd.rows.length === 0) {
                return res.status(404).json({ erro: "Comentário não encontrado" });
            }

            const r = upd.rows[0];
            return res.status(200).json({
                _id: r.id,
                id: r.id,
                gameId: r.game_id,
                texto: r.texto,
                dataCriacao: r.data_criacao
            });
        }
        res.status(400).json({ erro: "ID do comentário não informado" });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao editar comentario. " + error.message });
    }
};

const remove = async (req, res) => {
    try {
        const comentarioId = req.params.comentarioId;

        const delRes = await query(`
            DELETE FROM comentarios
            WHERE id::text = $1 OR mongo_id = $1
            RETURNING id
        `, [comentarioId]);

        if (delRes.rows.length === 0) {
            return res.status(404).json({ erro: "Comentário não encontrado." });
        }
        res.status(200).json({ mensagem: "Comentário deletado com sucesso." });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao deletar comentário. " + error.message });
    }
};

export default {
    getComentario,
    create,
    update,
    remove
};

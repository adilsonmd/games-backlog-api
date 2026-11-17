import { query } from '../../config/DbClient.js';

const getAll = async (req, res) => {
    try {
        const resDb = await query(`
            SELECT c.id, c.nome, c.created_at, c.mongo_id,
                COALESCE(
                    json_agg(
                        json_build_object(
                            '_id', g.id,
                            'id', g.id,
                            'titulo', g.titulo,
                            'status', g.status,
                            'statusCompra', g.status_compra,
                            'status_compra', g.status_compra,
                            'plataformaAdquirida', g.plataforma_adquirida,
                            'plataforma_adquirida', g.plataforma_adquirida,
                            'horasJogadas', g.horas_jogadas,
                            'horas_jogadas', g.horas_jogadas,
                            'urlImagem', g.url_imagem,
                            'url_imagem', g.url_imagem,
                            'fotos', COALESCE(img.fotos, '[]'::json)
                        )
                    ) FILTER (WHERE g.id IS NOT NULL), '[]'
                ) AS games
            FROM colecoes c
            LEFT JOIN colecao_games cg ON cg.colecao_id = c.id
            LEFT JOIN games g ON g.id = cg.game_id
            LEFT JOIN LATERAL (
                SELECT json_agg(
                    json_build_object('_id', i.id, 'id', i.id, 'url', i.url, 'isCover', i.is_cover)
                ) AS fotos
                FROM images i WHERE i.game_id = g.id AND i.is_cover = true
            ) img ON true
            GROUP BY c.id
            ORDER BY c.nome ASC
        `);

        const colecoes = resDb.rows.map(cc => {
            let games = Array.isArray(cc.games) ? cc.games : [];
            let numeroJogos = games.length;
            let finalizados = games.reduce((acc, game) => {
                if (game && game.status === 'Finalizado') {
                    return acc + 1;
                }
                return acc;
            }, 0);

            let valor = numeroJogos > 0 ? Math.round((finalizados / numeroJogos) * 100) : 0;
            return {
                _id: cc.id,
                id: cc.id,
                nome: cc.nome,
                created_at: cc.created_at,
                games,
                progresso: valor,
                total: numeroJogos,
                finalizados: finalizados
            };
        });

        res.status(200).json(colecoes);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar coleções. " + error.message });
    }
};

const getId = async (req, res) => {
    try {
        const colecaoId = req.params.id;

        const resDb = await query(`
            SELECT c.id, c.nome, c.created_at, c.mongo_id,
                COALESCE(
                    json_agg(
                        json_build_object(
                            '_id', g.id,
                            'id', g.id,
                            'titulo', g.titulo,
                            'status', g.status,
                            'statusCompra', g.status_compra,
                            'status_compra', g.status_compra,
                            'plataformaAdquirida', g.plataforma_adquirida,
                            'horasJogadas', g.horas_jogadas,
                            'urlImagem', g.url_imagem,
                            'fotos', COALESCE(img.fotos, '[]'::json)
                        )
                    ) FILTER (WHERE g.id IS NOT NULL), '[]'
                ) AS games
            FROM colecoes c
            LEFT JOIN colecao_games cg ON cg.colecao_id = c.id
            LEFT JOIN games g ON g.id = cg.game_id
            LEFT JOIN LATERAL (
                SELECT json_agg(
                    json_build_object('_id', i.id, 'id', i.id, 'url', i.url, 'isCover', i.is_cover)
                ) AS fotos
                FROM images i WHERE i.game_id = g.id AND i.is_cover = true
            ) img ON true
            WHERE c.id::text = $1 OR c.mongo_id = $1
            GROUP BY c.id
        `, [colecaoId]);

        if (resDb.rows.length === 0) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }

        const cc = resDb.rows[0];
        res.status(200).json({
            _id: cc.id,
            id: cc.id,
            nome: cc.nome,
            created_at: cc.created_at,
            games: cc.games || []
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao buscar coleção. " + error.message });
    }
};

const create = async (req, res) => {
    try {
        const { nome, games } = req.body;
        const ins = await query(`INSERT INTO colecoes (nome) VALUES ($1) RETURNING *`, [nome]);
        const col = ins.rows[0];

        if (Array.isArray(games) && games.length > 0) {
            for (const g of games) {
                const gId = g._id || g.id;
                if (!gId) continue;
                const gRes = await query(`SELECT id FROM games WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [gId]);
                if (gRes.rows.length > 0) {
                    await query(`
                        INSERT INTO colecao_games (colecao_id, game_id)
                        VALUES ($1, $2)
                        ON CONFLICT (colecao_id, game_id) DO NOTHING
                    `, [col.id, gRes.rows[0].id]);
                }
            }
        }

        res.status(201).json({
            _id: col.id,
            id: col.id,
            nome: col.nome,
            games: games || []
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar coleção. " + error.message });
    }
};

const update = async (req, res) => {
    try {
        const colecaoId = req.params.id;
        const { nome, games } = req.body;

        const check = await query(`SELECT id FROM colecoes WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [colecaoId]);
        if (check.rows.length === 0) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }
        const realId = check.rows[0].id;

        if (nome) {
            await query(`UPDATE colecoes SET nome = $1 WHERE id = $2`, [nome, realId]);
        }

        if (Array.isArray(games)) {
            await query(`DELETE FROM colecao_games WHERE colecao_id = $1`, [realId]);
            for (const g of games) {
                const gId = g._id || g.id;
                if (!gId) continue;
                const gRes = await query(`SELECT id FROM games WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [gId]);
                if (gRes.rows.length > 0) {
                    await query(`
                        INSERT INTO colecao_games (colecao_id, game_id)
                        VALUES ($1, $2)
                        ON CONFLICT (colecao_id, game_id) DO NOTHING
                    `, [realId, gRes.rows[0].id]);
                }
            }
        }

        const updated = await query(`SELECT id, nome, created_at FROM colecoes WHERE id = $1`, [realId]);
        const cc = updated.rows[0];

        res.status(200).json({
            _id: cc.id,
            id: cc.id,
            nome: cc.nome,
            games: games || []
        });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao atualizar coleção. " + error.message });
    }
};

const remove = async (req, res) => {
    try {
        const colecaoId = req.params.id;
        const delRes = await query(`DELETE FROM colecoes WHERE id::text = $1 OR mongo_id = $1 RETURNING id`, [colecaoId]);

        if (delRes.rows.length === 0) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }
        res.status(200).json({ mensagem: "Coleção deletada com sucesso." });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao deletar coleção. " + error.message });
    }
};

export default {
    getAll,
    getId,
    create,
    update,
    remove
};

import { query } from '../../config/DbClient.js';
import { formatGame } from '../../helpers/gameHelper.js';

const getAll = async (req, res) => {
    try {
        const page = Number(req.query.page) || 0;
        const limit = Number(req.query.limit) || 25;
        const orderby = req.query.orderby || 'titulo';
        const direction = req.query.direction || 'asc';
        const q = req.query.search || null;

        const whereClauses = [];
        const values = [];

        if (q && q.trim() !== "") {
            let tempQ = q.trim();

            if (tempQ.includes('switch:')) {
                whereClauses.push(`plataforma_adquirida && ARRAY['SWITCH', 'SWITCH2']`);
                tempQ = tempQ.replace('switch:', '').trim();
            } else if (tempQ.includes('steam:')) {
                whereClauses.push(`plataforma_adquirida && ARRAY['PC']`);
                tempQ = tempQ.replace('steam:', '').trim();
            } else if (tempQ.includes('psn:')) {
                whereClauses.push(`plataforma_adquirida && ARRAY['PS5', 'PS4']`);
                tempQ = tempQ.replace('psn:', '').trim();
            }

            if (tempQ.length > 0) {
                values.push(`%${tempQ}%`);
                whereClauses.push(`titulo ILIKE $${values.length}`);
            }
        }

        if (req.query.midia) {
            let midia = req.query.midia;
            if (midia === 'digital') {
                whereClauses.push(`midia_digital = true`);
            } else if (midia === 'fisica') {
                whereClauses.push(`midia_fisica = true`);
            }
        }

        if (req.query.status) {
            values.push(req.query.status);
            whereClauses.push(`status = $${values.length}`);
        }

        if (req.query.statusCompra) {
            values.push(req.query.statusCompra);
            whereClauses.push(`status_compra = $${values.length}`);
        }

        const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

        // Contagem total
        const countRes = await query(`SELECT COUNT(*)::int AS count FROM games ${whereSql}`, values);
        const total = countRes.rows[0].count;

        // Ordenação segura
        const allowedOrders = {
            titulo: 'titulo',
            lancamento: 'lancamento',
            created_at: 'created_at',
            horasJogadas: 'horas_jogadas',
            horas_jogadas: 'horas_jogadas',
            ultimaSessao: 'ultima_sessao',
            ultima_sessao: 'ultima_sessao'
        };
        const sortCol = allowedOrders[orderby] || 'titulo';
        const sortDir = direction.toLowerCase() === 'desc' ? 'DESC' : 'ASC';

        const offset = page * limit;
        const queryValues = [...values, limit, offset];
        const dataRes = await query(`
            SELECT * FROM games
            ${whereSql}
            ORDER BY ${sortCol} ${sortDir}
            LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
        `, queryValues);

        const response = dataRes.rows.map(formatGame);

        let json = {
            games: response,
            pageInfo: {
                lastPage: (page + 1) * limit >= total,
                page: page,
                limit: page,
                totalCount: total
            }
        };

        res.status(200).json(json);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar jogos. " + error.message });
    }
};

const getById = async (req, res) => {
    try {
        const id = req.params.id;
        const resDb = await query(`
            SELECT * FROM games
            WHERE id::text = $1 OR mongo_id = $1
            LIMIT 1
        `, [id]);

        if (resDb.rows.length === 0) {
            return res.status(404).json({ erro: "Jogo não encontrado" });
        }

        res.status(200).json(formatGame(resDb.rows[0]));
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar jogos" });
    }
};

const create = async (req, res) => {
    try {
        let data = req.body;

        if (data.psn_id) {
            data.psn_id = data.psn_id.replace('-', '');
        }

        const plataformas = Array.isArray(data.plataformaAdquirida)
            ? data.plataformaAdquirida
            : (Array.isArray(data.plataforma_adquirida) ? data.plataforma_adquirida : []);

        const insertRes = await query(`
            INSERT INTO games (
                igdb_id, steam_id, psn_id, titulo, lancamento, status_compra, status,
                url_imagem, horas_jogadas, plataforma_adquirida, ultima_sessao,
                midia_fisica, midia_digital, namorada_flag, favorito_flag
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
            RETURNING *
        `, [
            data.igdb_id ?? null,
            data.steam_id ?? null,
            data.psn_id ?? null,
            data.titulo,
            data.lancamento ? new Date(data.lancamento) : null,
            data.statusCompra || data.status_compra || 'Wishlist',
            data.status || 'Backlog',
            data.urlImagem || data.url_imagem || null,
            data.horasJogadas ?? data.horas_jogadas ?? 0,
            plataformas,
            data.ultimaSessao ? new Date(data.ultimaSessao) : (data.ultima_sessao ? new Date(data.ultima_sessao) : null),
            data.midiaFisica !== undefined ? !!data.midiaFisica : !!data.midia_fisica,
            data.midiaDigital !== undefined ? !!data.midiaDigital : !!data.midia_digital,
            !!data.namorada_flag,
            !!data.favorito_flag
        ]);

        res.status(201).json(formatGame(insertRes.rows[0]));
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar jogo. " + error.message });
    }
};

const update = async (req, res) => {
    try {
        const id = req.params.id;
        let data = req.body;

        if (data.psn_id) {
            data.psn_id = data.psn_id.replace('-', '');
        }

        const check = await query(`SELECT id FROM games WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [id]);
        if (check.rows.length === 0) {
            return res.status(404).json({ erro: "Jogo não encontrado" });
        }
        const realId = check.rows[0].id;

        const fields = [];
        const values = [];

        if (data.titulo !== undefined) { values.push(data.titulo); fields.push(`titulo = $${values.length}`); }
        if (data.igdb_id !== undefined) { values.push(data.igdb_id); fields.push(`igdb_id = $${values.length}`); }
        if (data.steam_id !== undefined) { values.push(data.steam_id); fields.push(`steam_id = $${values.length}`); }
        if (data.psn_id !== undefined) { values.push(data.psn_id); fields.push(`psn_id = $${values.length}`); }
        if (data.lancamento !== undefined) { values.push(data.lancamento ? new Date(data.lancamento) : null); fields.push(`lancamento = $${values.length}`); }
        if (data.statusCompra !== undefined || data.status_compra !== undefined) {
            values.push(data.statusCompra ?? data.status_compra); fields.push(`status_compra = $${values.length}`);
        }
        if (data.status !== undefined) { values.push(data.status); fields.push(`status = $${values.length}`); }
        if (data.urlImagem !== undefined || data.url_imagem !== undefined) {
            values.push(data.urlImagem ?? data.url_imagem); fields.push(`url_imagem = $${values.length}`);
        }
        if (data.horasJogadas !== undefined || data.horas_jogadas !== undefined) {
            values.push(data.horasJogadas ?? data.horas_jogadas); fields.push(`horas_jogadas = $${values.length}`);
        }
        if (data.plataformaAdquirida !== undefined || data.plataforma_adquirida !== undefined) {
            const arr = data.plataformaAdquirida ?? data.plataforma_adquirida;
            values.push(Array.isArray(arr) ? arr : []);
            fields.push(`plataforma_adquirida = $${values.length}`);
        }
        if (data.ultimaSessao !== undefined || data.ultima_sessao !== undefined) {
            const sessao = data.ultimaSessao ?? data.ultima_sessao;
            values.push(sessao ? new Date(sessao) : null);
            fields.push(`ultima_sessao = $${values.length}`);
        }
        if (data.midiaFisica !== undefined || data.midia_fisica !== undefined) {
            values.push(!!(data.midiaFisica ?? data.midia_fisica)); fields.push(`midia_fisica = $${values.length}`);
        }
        if (data.midiaDigital !== undefined || data.midia_digital !== undefined) {
            values.push(!!(data.midiaDigital ?? data.midia_digital)); fields.push(`midia_digital = $${values.length}`);
        }
        if (data.namorada_flag !== undefined) { values.push(!!data.namorada_flag); fields.push(`namorada_flag = $${values.length}`); }
        if (data.favorito_flag !== undefined) { values.push(!!data.favorito_flag); fields.push(`favorito_flag = $${values.length}`); }

        if (fields.length === 0) {
            const curr = await query(`SELECT * FROM games WHERE id = $1`, [realId]);
            return res.status(200).json(formatGame(curr.rows[0]));
        }

        values.push(realId);
        const updateRes = await query(`
            UPDATE games SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *
        `, values);

        res.status(200).json(formatGame(updateRes.rows[0]));
    } catch (error) {
        res.status(500).json({ erro: "Erro ao cadastrar jogo", detail: error.message });
    }
};

const remove = async (req, res) => {
    try {
        const id = req.params?.id ?? "";
        if (!id) {
            return res.status(404).json({ erro: "Parametro 'ID' invalido" });
        }

        const delRes = await query(`DELETE FROM games WHERE id::text = $1 OR mongo_id = $1 RETURNING id`, [id]);
        if (delRes.rows.length === 0) {
            return res.status(400).json({ erro: "Não foi possível remover o jogo" });
        }

        res.status(204).send();
    } catch (error) {
        res.status(500).json({ erro: "Erro ao remover o jogo" });
    }
};

const getWishlist = async (req, res) => {
    try {
        const response = await query(`
            SELECT g.*,
                COALESCE(
                    json_agg(
                        json_build_object(
                            '_id', img.id,
                            'id', img.id,
                            'url', img.url,
                            'isCover', img.is_cover,
                            'gameId', g.id
                        )
                    ) FILTER (WHERE img.id IS NOT NULL), '[]'
                ) AS fotos
            FROM games g
            LEFT JOIN images img ON img.game_id = g.id AND img.is_cover = true
            WHERE g.status_compra = 'Wishlist'
            GROUP BY g.id
            ORDER BY g.titulo ASC
        `);

        res.status(200).json(response.rows.map(formatGame));
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar jogos da wishlist", details: error.message });
    }
};

const removeDuplicates = async (req, res) => {
    try {
        const delRes = await query(`
            DELETE FROM games
            WHERE id NOT IN (
                SELECT MIN(id) FROM games GROUP BY lower(trim(titulo))
            )
            RETURNING id
        `);

        if (delRes.rows.length > 0) {
            res.status(200).json({ message: "Sucesso", count: delRes.rows.length });
        } else {
            res.status(204).json({ message: "Nenhum duplicado encontrado. " });
        }
    } catch (error) {
        res.status(500).json({ erro: "Erro ao remover", detail: error.message });
    }
};

const getDashboardData = async (req, res) => {
    try {
        const resDb = await query(`
            SELECT 
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'Finalizado')::int AS finalizados,
                COUNT(*) FILTER (WHERE status_compra = 'Wishlist')::int AS wishlist
            FROM games
        `);

        res.status(200).json(resDb.rows[0] || { total: 0, finalizados: 0, wishlist: 0 });
    } catch (error) {
        res.status(500).json({ erro: "Erro ao recuperar dados do dashboard", detail: error.message });
    }
};

const getByStatus = async (req, res) => {
    try {
        const statusCompra = req.query?.statusCompra ?? 'Adquirido';
        const status = req.query?.status ?? 'Jogando';

        const response = await query(`
            SELECT g.*,
                COALESCE(
                    json_agg(
                        json_build_object(
                            '_id', img.id,
                            'id', img.id,
                            'url', img.url,
                            'isCover', img.is_cover,
                            'gameId', g.id
                        )
                    ) FILTER (WHERE img.id IS NOT NULL), '[]'
                ) AS fotos
            FROM games g
            LEFT JOIN images img ON img.game_id = g.id AND img.is_cover = true
            WHERE g.status_compra = $1 AND g.status = $2
            GROUP BY g.id
            ORDER BY g.titulo ASC
        `, [statusCompra, status]);

        if (!response.rows || response.rows.length === 0) {
            res.status(400).json({ erro: "Não encontrado" });
        } else {
            res.status(200).json(response.rows.map(formatGame));
        }
    } catch (error) {
        res.status(500).json({ erro: "Nao foi possivel obter", detail: error.message });
    }
};

const getTimelineGames = async (req, res) => {
    try {
        const response = await query(`
            SELECT * FROM games
            WHERE status_compra = 'Wishlist' AND lancamento IS NOT NULL
            ORDER BY lancamento ASC, titulo ASC
        `);

        if (!response.rows || response.rows.length === 0) {
            res.status(400).json({ erro: "Não encontrado" });
        } else {
            res.status(200).json(response.rows.map(formatGame));
        }
    } catch (error) {
        res.status(500).json({ erro: "Nao foi possivel obter", detail: error.message });
    }
};

export default {
    getAll,
    getById,
    create,
    update,
    remove,
    getWishlist,
    removeDuplicates,
    getDashboardData,
    getByStatus,
    getTimelineGames
};

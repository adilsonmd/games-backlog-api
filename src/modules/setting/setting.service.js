import { query } from "../../config/DbClient.js";

async function getAll() {
    try {
        const allSettings = await query(`SELECT * FROM settings ORDER BY key ASC`);
        return allSettings.rows.map(r => ({
            _id: r.id,
            id: r.id,
            key: r.key,
            value: r.value,
            description: r.description
        }));
    } catch (error) {
        console.error("Erro ao listar settings:", error);
        return [];
    }
}

async function getById(id) {
    try {
        const resDb = await query(`SELECT * FROM settings WHERE id::text = $1 OR mongo_id = $1 LIMIT 1`, [id]);
        if (resDb.rows.length === 0) return null;
        const r = resDb.rows[0];
        return {
            _id: r.id,
            id: r.id,
            key: r.key,
            value: r.value,
            description: r.description
        };
    } catch (error) {
        console.error("Erro ao buscar setting:", error);
        return null;
    }
}

async function create(setting) {
    try {
        const { key, value, description } = setting;
        const ins = await query(`
            INSERT INTO settings (key, value, description)
            VALUES ($1, $2, $3)
            RETURNING *
        `, [key, value ?? '', description ?? '']);
        const r = ins.rows[0];
        return {
            _id: r.id,
            id: r.id,
            key: r.key,
            value: r.value,
            description: r.description
        };
    } catch (erro) {
        console.error("Erro ao criar setting:", erro);
        throw erro;
    }
}

async function update(id, body) {
    try {
        const { key, value, description } = body;
        const upd = await query(`
            UPDATE settings
            SET 
                key = COALESCE($1, key),
                value = COALESCE($2, value),
                description = COALESCE($3, description)
            WHERE id::text = $4 OR mongo_id = $4
            RETURNING *
        `, [key ?? null, value ?? null, description ?? null, id]);

        if (upd.rows.length === 0) return null;
        const r = upd.rows[0];
        return {
            _id: r.id,
            id: r.id,
            key: r.key,
            value: r.value,
            description: r.description
        };
    } catch (erro) {
        console.error("Erro ao atualizar setting:", erro);
        throw erro;
    }
}

async function getSetting(key) {
    try {
        const resDb = await query(`SELECT value FROM settings WHERE key = $1 LIMIT 1`, [key]);
        return resDb.rows.length > 0 ? resDb.rows[0].value : null;
    } catch (error) {
        console.error("Erro ao obter setting:", error);
        return null;
    }
}

export default {
    getAll,
    getById,
    create,
    update,
    getSetting
};

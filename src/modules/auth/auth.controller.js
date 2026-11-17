/** DEPRECATED - Agora autenticação é feita por Conteiner docker "Authelia" junto com LLDAP */
import * as jose from 'jose'
import bcrypt from 'bcryptjs';
import { query } from '../../config/DbClient.js';
import { signJWT } from "../../middlewares/auth.js";

const login = async (req, res) => {
    try {
        const { username, password } = req.body;
        const resDb = await query(`SELECT * FROM users WHERE username = $1 LIMIT 1`, [username]);
        const user = resDb.rows[0];

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).json({ error: "Credenciais inválidas" });
        }
        
        const token = await signJWT(user.id);

        res.json({ token });
    } catch (error) {
        res.status(500).json({ error: "Erro no login: " + error.message });
    }
};

export default {
    login
};

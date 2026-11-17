import pg from 'pg';

const { Pool } = pg;

let pool = null;
let isConnected = false;

export const getPool = () => {
  if (!pool) {
    const connectionString = process.env.POSTGRES_URL;
    if (!connectionString) {
      console.error('ERRO: POSTGRES_URL não está configurada!');
      throw new Error('POSTGRES_URL não está configurada no ambiente.');
    }
    pool = new Pool({
      connectionString,
      ssl: {
        rejectUnauthorized: false
      },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });

    pool.on('error', (err) => {
      console.error('Erro inesperado no pool do PostgreSQL:', err.message);
    });
  }
  return pool;
};

export const query = (text, params) => getPool().query(text, params);

export const connectDB = async () => {
  if (isConnected) return;
  try {
    const client = await getPool().connect();
    client.release();
    isConnected = true;
    console.log('🟢 PostgreSQL conectado com sucesso.');
  } catch (erro) {
    console.error('Erro ao conectar ao PostgreSQL:', erro.message);
    throw erro;
  }
};

export const disconnectDB = async () => {
  if (pool) {
    await pool.end();
    console.log('Conexão com PostgreSQL fechada pelo sistema.');
    isConnected = false;
    pool = null;
  }
};

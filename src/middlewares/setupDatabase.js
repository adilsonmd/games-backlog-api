import { connectDB } from '../config/DbClient.js';

export default async (req, res, next) => {
  try {
    await connectDB();
    return next();
  } catch (error) {
    console.error("[Middleware] Erro de conexão com PostgreSQL:", error.message);
    return res.status(500).json({ 
      error: "Erro de conexão com o banco de dados." 
    });
  }
};

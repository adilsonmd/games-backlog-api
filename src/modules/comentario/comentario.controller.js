import ComentarioSchema from '../../models/ComentarioSchema.js';

const getComentario = async (req, res) => {
    try {
        const gameId = req.params.gameId;

        const comentarios = await ComentarioSchema.find({ gameId: gameId }).sort({ createdAt: -1 }).exec();

        res.status(200).json(comentarios);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar comentários do jogo. " + error });
    }
};

const create = async (req, res) => {
    try {
        const novoComentario = await ComentarioSchema.create(req.body);
        res.status(201).json(novoComentario);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar comentário. " + error });
    }
};

const update = async (req, res) => {
    try {
        const id = req?.query?.id;
        const comentario = req.body;

        if (id) {
            const response = await ComentarioSchema.findByIdAndUpdate(id, comentario);
            if (!response) {
                res.status(404).json({erro: "Jogo não encontrado"});
                return;
            }
            res.status(200).json(response);
        }
    } catch (error) {
        res.status(400).json({ erro: "Erro ao editar comentario." + erro});
    }
}

const remove = async (req, res) => {
    try {
        const comentarioId = req.params.comentarioId;

        const comentarioDeletado = await ComentarioSchema.findByIdAndDelete(comentarioId).exec();

        if (!comentarioDeletado) {
            return res.status(404).json({ erro: "Comentário não encontrado." });
        }
        res.status(200).json({ mensagem: "Comentário deletado com sucesso." });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao deletar comentário. " + error });
    }
};

export default {
    getComentario,
    create,
    update,
    remove
};

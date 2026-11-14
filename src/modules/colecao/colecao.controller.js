import ColecaoSchema from '../../models/ColecaoSchema.js';

const getAll = async (req, res) => {
    try {
        const colecoes = await ColecaoSchema.find().sort({ nome: 1 }).lean().exec();

        if (!colecoes) {
            return res.status(200).json([]);
        }

        for (let cc of colecoes) {
            if (!cc.games || cc.games.length === 0) {
                cc.games = [];
                cc.progresso = 0;
                cc.total = 0;
                cc.finalizados = 0;
                continue;
            }

            let numeroJogos = cc.games.length;
            let finalizados = cc.games.reduce((acc, game) => {
                if (game && game.status === 'Finalizado') {
                    return acc + 1;
                }
                return acc;
            }, 0);

            let valor = Math.round((finalizados / numeroJogos) * 100);
            cc.progresso = valor;
            cc.total = numeroJogos;
            cc.finalizados = finalizados;
        }

        res.status(200).json(colecoes);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao listar coleções. " + error });
    }
};

const getId = async (req, res) => {
    try {
        const colecaoId = req.params.id;

        const colecao = await ColecaoSchema.findById(colecaoId).lean().exec();

        if (!colecao) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }

        res.status(200).json(colecao);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao buscar coleção. " + error });
    }
};

const create = async (req, res) => {
    try {
        console.log("Create", req.body);

        const colecao = await ColecaoSchema.create(req.body);
        res.status(201).json(colecao);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao cadastrar coleção. " + error });
    }
};

const update = async (req, res) => {
    try {
        const colecaoId = req.params.id;

        const colecaoAtualizada = await ColecaoSchema.findByIdAndUpdate(
            colecaoId,
            { $set: req.body },
            { new: true }
        ).lean().exec();

        if (!colecaoAtualizada) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }
        res.status(200).json(colecaoAtualizada);
    } catch (error) {
        res.status(400).json({ erro: "Erro ao atualizar coleção. " + error });
    }
};

const remove = async (req, res) => {
    try {
        const colecaoId = req.params.id;

        const colecaoDeletada = await ColecaoSchema.findByIdAndDelete(colecaoId);

        if (!colecaoDeletada) {
            return res.status(404).json({ erro: "Coleção não encontrada." });
        }
        res.status(200).json({ mensagem: "Coleção deletada com sucesso." });
    } catch (error) {
        res.status(400).json({ erro: "Erro ao deletar coleção. " + error });
    }
};

export default {
    getAll,
    getId,
    create,
    update,
    remove
};

export const formatGame = (row) => {
  if (!row) return null;
  return {
    _id: row.id,
    id: row.id,
    mongo_id: row.mongo_id || null,
    igdb_id: row.igdb_id,
    steam_id: row.steam_id,
    psn_id: row.psn_id,
    titulo: row.titulo,
    lancamento: row.lancamento,
    statusCompra: row.status_compra,
    status_compra: row.status_compra,
    status: row.status,
    urlImagem: row.url_imagem,
    url_imagem: row.url_imagem,
    horasJogadas: row.horas_jogadas !== null ? Number(row.horas_jogadas) : 0,
    horas_jogadas: row.horas_jogadas !== null ? Number(row.horas_jogadas) : 0,
    plataformaAdquirida: Array.isArray(row.plataforma_adquirida) ? row.plataforma_adquirida : [],
    plataforma_adquirida: Array.isArray(row.plataforma_adquirida) ? row.plataforma_adquirida : [],
    ultimaSessao: row.ultima_sessao,
    ultima_sessao: row.ultima_sessao,
    midiaFisica: !!row.midia_fisica,
    midia_fisica: !!row.midia_fisica,
    midiaDigital: !!row.midia_digital,
    midia_digital: !!row.midia_digital,
    namorada_flag: !!row.namorada_flag,
    favorito_flag: !!row.favorito_flag,
    created_at: row.created_at,
    fotos: row.fotos || []
  };
};

import type { NamespaceCatalog } from '../../format';

const cards = {
  shareButtonDefault: 'Compartilhar',
  shareGenerateError: 'Não foi possível gerar a imagem agora. Tente novamente.',
  shareSharedStatus: 'Imagem compartilhada',
  shareDownloadedLinkCopiedStatus: 'Imagem baixada e texto com o link copiado',
  shareDownloadedStatus: 'Imagem baixada',
  shareDownloadError: 'Não foi possível baixar a imagem agora. Tente novamente.',
  errUnavailable: 'Serviço indisponível',
  errUnauthenticated: 'Não autenticado',
  errProfileNotFound: 'Perfil não encontrado',
  errMatchInsufficient: 'Match insuficiente para gerar card',
  errGroupNotFound: 'Grupo não encontrado',
  errRetroUnavailable: 'Retrospectiva indisponível',
  errReviewNotFound: 'Avaliação não encontrada',
  matchBadge: 'Match de gosto',
  matchYouAnd: 'Você e {name}',
  matchGenreAffinityPrefix: 'Afinidade de gênero',
  matchAgreeHeading: 'Onde vocês concordam',
  matchClashHeading: 'Onde vocês brigam',
  matchClashDiffPts: 'diferença de {diff} pts',
  retroBadge: 'Retrospectiva · {period}',
  retroGroupReviews: {
    one: 'avaliação',
    other: 'avaliações',
  },
  retroGroupAverage: 'média do grupo',
  retroBestAlbum: 'Melhor disco do período',
  retroMostActive: 'Mais ativo',
  retroPolemica: 'Polêmica',
  retroGroupFooter: 'Grupo no Lado B',
  retroYouFallback: 'Você',
  retroPersonalAlbums: {
    one: 'disco avaliado',
    other: 'discos avaliados',
  },
  retroPersonalAverage: 'sua média',
  retroTopMatch: 'Maior sintonia no período',
  reviewBadge: 'Avaliação',
  reviewFavoriteTrack: 'Faixa favorita:',
} as const satisfies NamespaceCatalog;

export default cards;

import type { NamespaceCatalog } from '../../format';

const artist = {
  metadataNotFound: 'Artista não encontrado',
  metadataFallback: 'Artista',
  loading: 'Carregando artista',
  notFoundHeading: 'Artista não encontrado',
  notFoundDescription: 'Esse artista não existe no catálogo ou o link está incompleto.',
  notFoundSearchCta: 'Buscar discos',
  albumsOnLadoBCount: {
    one: '1 disco no Lado B',
    other: '{count} discos no Lado B',
  },
  inLadoBHeading: 'No Lado B',
  inLadoBListAria: 'Discos de {artist} no Lado B',
  reviewCountUnit: {
    one: '1 avaliação',
    other: '{count} avaliações',
  },
  averageLabel: 'média',
  yourScoreLabel: 'sua nota',
  youAndArtistHeading: 'Você e {artist}',
  viewerRatedCount: {
    one: '1 disco avaliado',
    other: '{count} discos avaliados',
  },
  viewerAverageLabel: 'sua média',
  viewerTopAlbumLabel: 'seu favorito:',
  discographyHeading: 'Discografia',
  discographyListAria: 'Discografia de {artist}',
  discographyUnavailable: 'Não foi possível carregar o restante da discografia do Deezer agora.',
  discographyAllShown: 'Todos os discos encontrados já estão listados acima.',
  discographyEmpty: 'Nenhum disco encontrado no catálogo.',
} as const satisfies NamespaceCatalog;

export default artist;

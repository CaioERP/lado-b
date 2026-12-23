import type { NamespaceCatalog } from '../../format';

const artist = {
  metadataNotFound: 'Artista não encontrado',
  metadataFallback: 'Artista',
  loading: 'Carregando artista',
  notFoundHeading: 'Artista não encontrado',
  notFoundDescription: 'Esse artista não existe no catálogo ou o link está incompleto.',
  notFoundSearchCta: 'Buscar discos',
  headerHeardCount: {
    one: 'Você ouviu 1 disco',
    other: 'Você ouviu {count} discos',
  },
  headerAverage: 'média {score}',
  starterHeading: 'Comece por este',
  starterFriendsSummary: {
    one: '1 amigo · média {score}',
    other: '{count} amigos · média {score}',
  },
  starterQueueAction: 'Quero ouvir',
  starterQueuedAction: 'Na sua fila',
  starterOpenAlbumAction: 'Abrir disco',
  starterQueuedStatus: '{title} adicionado à sua fila.',
  friendsHeading: 'Avaliados por amigos',
  friendsListAria: 'Discos de {artist} avaliados por amigos',
  friendsShowMore: {
    one: 'Ver mais 1 disco',
    other: 'Ver mais {count} discos',
  },
  friendsTwoNames: '{first} e {second}',
  friendsThreeNames: '{first}, {second} e {third}',
  friendsManyNames: {
    one: '{first}, {second} e mais 1',
    other: '{first}, {second} e mais {count}',
  },
  friendScoreYou: 'você',
  friendScoreAverage: 'média',
  discographyHeading: 'Discografia',
  discographyListAria: 'Discografia de {artist}',
  discographyFiltersAria: 'Filtrar discografia por tipo',
  kindStudio: 'Estúdio',
  kindLive: 'Ao vivo',
  kindCompilation: 'Coletâneas',
  kindOther: 'Outros',
  discographySortLabel: 'Ordenar discografia',
  sortNewest: 'Mais novos',
  sortOldest: 'Mais antigos',
  sortPopular: 'Mais populares',
  discographyShowMore: {
    one: 'Ver mais 1 disco',
    other: 'Ver mais {count} discos',
  },
  catalogFetchingNotice: 'Buscando o ano e o tipo dos discos.',
  discographyUnavailable: 'Não foi possível carregar o restante da discografia do Deezer agora.',
  discographyEmpty: 'Nenhum disco encontrado no catálogo.',
} as const satisfies NamespaceCatalog;

export default artist;

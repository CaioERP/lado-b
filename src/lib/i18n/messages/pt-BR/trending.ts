import type { NamespaceCatalog } from '../../format';

const trending = {
  metadataTitle: 'Em alta',
  loading: 'Carregando Em alta',
  heading: 'Em alta',
  subtitle: 'Os discos mais avaliados nos últimos 7 dias',
  sortNavAria: 'Ordenar discos em alta',
  sortAvaliados: 'Mais avaliados',
  sortNota: 'Melhor nota',
  rankedListAria: 'Discos em alta na semana',
  albumMeta: {
    one: '1 avaliação · média {score}',
    other: '{count} avaliações · média {score}',
  },
  yourScore: 'Sua nota {score}',
  coverAlt: 'Capa de {title}',
  reviewersListAria: 'Quem avaliou {title}',
  profileAria: 'Perfil de {name}',
  moreReviewers: '+{count}',
  peopleHeading: 'Quem está avaliando',
  peopleListAria: 'Pessoas avaliando esta semana',
  peopleAlbumsCount: {
    one: '1 disco esta semana',
    other: '{count} discos esta semana',
  },
  emptyWindow: 'Nenhum disco foi avaliado nos últimos 7 dias ainda. Que tal puxar a fila?',
  emptySearchCta: 'Buscar discos',
  emptyByScore: 'Nenhum disco alcançou pelo menos 2 avaliações nos últimos 7 dias ainda.',
  switchToMostReviewedCta: 'Ver mais avaliados',
} as const satisfies NamespaceCatalog;

export default trending;

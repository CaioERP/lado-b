import type { NamespaceCatalog } from '../../format';

const trending = {
  metadataTitle: 'Em alta',
  loading: 'Carregando Em alta',
  heading: 'Em alta na semana',
  sortNavAria: 'Ordenar discos em alta',
  sortAvaliados: 'Mais avaliados',
  sortNota: 'Melhor nota',
  rankedListAria: 'Discos em alta na semana',
  rankPositionSr: '{position}º lugar:',
  albumReviewsCount: {
    one: '1 avaliação',
    other: '{count} avaliações',
  },
  scoreYou: 'você {score}',
  scoreAverageLabel: 'média',
  featuredReviewAuthor: '{name} deu {score}',
  featuredReviewYou: 'Você deu {score}',
  featureQueueCta: 'Quero ouvir',
  inQueueCta: 'Na fila',
  addToQueueRowCta: '+ Fila',
  addToQueueRowAria: 'Pôr na fila: {title}',
  reviewersListAria: 'Quem avaliou {title}',
  profileAria: 'Perfil de {name}',
  peopleHeading: 'Quem mais avaliou',
  peopleListAria: 'Pessoas avaliando esta semana',
  peopleRailAria: 'Quem mais avaliou',
  peopleAlbumsCount: {
    one: '1 disco na semana',
    other: '{count} discos na semana',
  },
  emptyWindow: 'Nenhum disco foi avaliado nos últimos 7 dias ainda. Que tal puxar a fila?',
  emptySearchCta: 'Buscar discos',
  emptyByScore: 'Nenhum disco alcançou pelo menos 2 avaliações nos últimos 7 dias ainda.',
  switchToMostReviewedCta: 'Ver mais avaliados',
  railAria: 'Em alta e quem seguir',
  railHeading: 'Em alta na semana',
  railListAria: 'Discos mais avaliados na semana',
  railAlbumMeta: {
    one: '1 avaliação · média {score}',
    other: '{count} avaliações · média {score}',
  },
  railSeeAll: 'Ver tudo',
  railPeopleHeading: 'Quem seguir',
  railPeopleListAria: 'Pessoas avaliando esta semana que você ainda não segue',
} as const satisfies NamespaceCatalog;

export default trending;

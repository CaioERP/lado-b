import type { NamespaceCatalog } from '../../format';

const reveal = {
  reviewsSubheading: 'Avaliações completas',
  reviewsListAria: 'Avaliações da Rodada {number}',
  youParen: '(você)',
  favoriteTrackLabel: 'Faixa favorita:',
  tagsAria: 'Tags',
  publishedNotice: 'Nota publicada. Agora você vê as notas do grupo.',
} as const satisfies NamespaceCatalog;

export default reveal;

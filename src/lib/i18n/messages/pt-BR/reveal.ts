import type { NamespaceCatalog } from '../../format';

const reveal = {
  reviewsSubheading: 'Avaliações completas',
  reviewsListAria: 'Avaliações da Rodada {number}',
  youParen: '(você)',
  favoriteTrackLabel: 'Faixa favorita:',
  tagsAria: 'Tags',
} as const satisfies NamespaceCatalog;

export default reveal;

import type { NamespaceCatalog } from '../../format';

const reveal = {
  headingDone: 'Avaliações',
  headingRevealing: 'Notas reveladas',
  statusAnimating: 'Virando o disco',
  statusReady: 'Pronto para virar',
  statusDone: 'Lado B aberto',
  startButton: 'Virar o disco',
  skipButton: 'Virar tudo',
  replayButton: 'Ver de novo',
  highestScoreLabel: 'Nota mais alta',
  lowestScoreLabel: 'Mais baixa',
  reviewsSubheading: 'Avaliações completas',
  cardsListAria: 'Notas dos membros na rodada',
  reviewsListAria: 'Avaliações da Rodada {number}',
  youParen: '(você)',
  favoriteTrackLabel: 'Faixa favorita:',
  tagsAria: 'Tags',
  announcementScoresCount: {
    one: '1 nota revelada',
    other: '{count} notas reveladas',
  },
  announcementWithGroupScore: 'Lado B aberto. {countLabel}. Nota do grupo {score} de 10.',
  announcementPlain: 'Lado B aberto. {countLabel}.',
} as const satisfies NamespaceCatalog;

export default reveal;

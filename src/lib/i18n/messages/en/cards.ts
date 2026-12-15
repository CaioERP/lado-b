import type { MessageShape } from '../../format';
import type ptCards from '../pt-BR/cards';

const cards = {
  shareButtonDefault: 'Share',
  shareGenerateError: 'Could not generate the image right now. Please try again.',
  shareSharedStatus: 'Image shared',
  shareDownloadedLinkCopiedStatus: 'Image downloaded and text with the link copied',
  shareDownloadedStatus: 'Image downloaded',
  shareDownloadError: 'Could not download the image right now. Please try again.',
  errUnavailable: 'Service unavailable',
  errUnauthenticated: 'Unauthenticated',
  errProfileNotFound: 'Profile not found',
  errMatchInsufficient: 'Not enough match data to generate card',
  errGroupNotFound: 'Group not found',
  errRetroUnavailable: 'Recap unavailable',
  errReviewNotFound: 'Review not found',
  matchBadge: 'Taste match',
  matchYouAnd: 'You and {name}',
  matchGenreAffinityPrefix: 'Genre affinity',
  matchAgreeHeading: 'Where you agree',
  matchClashHeading: 'Where you clash',
  matchClashDiffPts: '{diff} pts apart',
  retroBadge: 'Recap · {period}',
  retroGroupReviews: {
    one: 'review',
    other: 'reviews',
  },
  retroGroupAverage: 'group average',
  retroBestAlbum: 'Top album of the period',
  retroMostActive: 'Most active',
  retroPolemica: 'Most divisive',
  retroGroupFooter: 'Group on Lado B',
  retroYouFallback: 'You',
  retroPersonalAlbums: {
    one: 'album rated',
    other: 'albums rated',
  },
  retroPersonalAverage: 'your average',
  retroTopMatch: 'Top match of the period',
  reviewBadge: 'Review',
  reviewFavoriteTrack: 'Favorite track:',
} as const satisfies MessageShape<typeof ptCards>;

export default cards;

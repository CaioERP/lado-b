import type { MessageShape } from '../../format';
import type ptSocial from '../pt-BR/social';

const social = {
  // GroupScoreBadge
  groupScoreLabel: 'Group score',
  polemicaBadge: 'Controversy',
  stdDevSimilar: 'similar scores',
  stdDevMixed: 'mixed scores',
  stdDevDivided: 'divided group',
  missingForGroupScore: {
    one: '1 member left for group score',
    other: '{count} members left for group score',
  },

  // PolemicaBlock
  polemicaGroupHeading: 'Group controversy',
  polemicaRoundHeading: 'Round controversy',
  polemicaBadgeNamed: 'Controversy: {name}',
  polemicaBadgeDetailsAria: 'View controversy details: {name}',
  coverAlt: 'Cover of {title}',
  polemicaSpread: 'scores range from {min} to {max}',
  polemicaGavePrefix: 'gave {minScore} and',
  polemicaGaveSuffix: 'gave {maxScore}',

  // Reactions
  reactionFogo: 'Fire',
  reactionCoracao: 'Love',
  reactionRisada: 'Haha',
  reactionConcordo: 'Agree',
  reactionDiscordo: 'Disagree',
  reactionAplauso: 'Applause',
  reactionPirei: 'Mind blown',
  reactionChorei: 'Made me cry',
  reactionDuvida: 'Not so sure',
  reactionOlhos: 'Eyes on this',
  reactionSono: 'Put me to sleep',
  reactionJoia: 'Hidden gem',
  reactionViewerSelf: 'You',
  reactionPeopleConjunction: ' and ',
  reactionPeopleMore: '{list} and {count} more',
  reactionsGroupAria: 'Reactions',
  reactButton: 'React',
  chooseReactionAria: 'Choose reaction',
  whoReactedButton: 'Who reacted',
  reactionPeopleSheetTitle: 'Who reacted',
  reactionPeopleCount: {
    one: '1 reaction',
    other: '{count} reactions',
  },
  reactionPeopleYouSuffix: '(you)',

  // Comments
  commentCta: 'Comment',
  commentOnReviewAria: 'Comment on review',
  commentCount: {
    one: '1 comment',
    other: '{count} comments',
  },
  commentsEmpty: 'No comments in this group yet. Start the conversation below.',
  commentsListAria: 'Comments',
  editedSuffix: ' (edited)',
  editCommentButton: 'Edit',
  deleteCommentButton: 'Delete',
  editCommentLabelSr: 'Edit comment',
  saveButton: 'Save',
  writeCommentLabelSr: 'Write a comment',
  writeCommentPlaceholder: 'Write a comment...',
  deleteCommentSheetTitle: 'Delete comment',
  deleteCommentOtherDesc: 'You are deleting {name}’s comment in this group.',
  deleteCommentOwnDesc: 'This permanently removes the comment from this group.',
  deleteCommentConfirm: 'Delete comment',

  // Validation & notices & server action errors
  errCommentEmpty: 'Write a comment before sending.',
  errCommentEmptyOnSave: 'Write a comment before saving.',
  errCommentMax: 'Comment can be at most {max} characters.',
  errSessionExpired: 'Your session expired. Sign in again to continue.',
  errInvalidReviewOrGroup: 'Invalid review or group.',
  errInvalidReaction: 'Invalid reaction.',
  errReactionUpdateFailed: 'Could not update your reaction right now. Please try again.',
  errReactionRemoveFailed: 'Could not remove your reaction right now. Please try again.',
  errReactionUnauthorized: 'You cannot react to this review in this group.',
  errReactionSaveFailed: 'Could not save your reaction right now. Please try again.',
  errCommentUnauthorized: 'You cannot comment on this review in this group.',
  errCommentRange: 'Comment must be between 1 and 1000 characters.',
  errCommentPublishFailed: 'Could not post your comment right now. Please try again.',
  commentPublishedNotice: 'Comment posted',
  errInvalidComment: 'Invalid comment.',
  errCommentEditFailed: 'Could not save your edit right now. Please try again.',
  errCommentEditOwnOnly: 'You can only edit your own comments.',
  commentUpdatedNotice: 'Comment updated',
  errCommentDeleteFailed: 'Could not delete the comment right now. Please try again.',
  errCommentDeleteUnauthorized: 'You do not have permission to delete this comment.',
  commentDeletedNotice: 'Comment deleted',
} as const satisfies MessageShape<typeof ptSocial>;

export default social;

import type { NamespaceCatalog } from '../../format';

const social = {
  // GroupScoreBadge
  groupScoreLabel: 'Nota do grupo',
  polemicaBadge: 'Polêmica',
  stdDevSimilar: 'notas parecidas',
  stdDevMixed: 'notas variadas',
  stdDevDivided: 'grupo dividido',
  missingForGroupScore: {
    one: 'Falta 1 membro para a nota do grupo',
    other: 'Faltam {count} membros para a nota do grupo',
  },

  // PolemicaBlock
  polemicaGroupHeading: 'Polêmica do grupo',
  polemicaRoundHeading: 'Polêmica na rodada',
  polemicaBadgeNamed: 'Polêmica: {name}',
  polemicaBadgeDetailsAria: 'Ver detalhes da polêmica: {name}',
  coverAlt: 'Capa de {title}',
  polemicaSpread: 'as notas vão de {min} a {max}',
  polemicaGavePrefix: 'deu {minScore} e',
  polemicaGaveSuffix: 'deu {maxScore}',

  // Reactions
  reactionFogo: 'Fogo',
  reactionCoracao: 'Amei',
  reactionRisada: 'Risada',
  reactionConcordo: 'Concordo',
  reactionDiscordo: 'Discordo',
  reactionAplauso: 'Aplausos',
  reactionPirei: 'Pirei',
  reactionChorei: 'Chorei',
  reactionDuvida: 'Será?',
  reactionOlhos: 'De olho',
  reactionSono: 'Deu sono',
  reactionJoia: 'Joia rara',
  reactionsGroupAria: 'Reações',
  reactButton: 'Reagir',
  chooseReactionAria: 'Escolher reação',

  // Comments
  commentCta: 'Comentar',
  commentOnReviewAria: 'Comentar na avaliação',
  commentCount: {
    one: '1 comentário',
    other: '{count} comentários',
  },
  commentsEmpty: 'Nenhum comentário ainda neste grupo. Puxe o assunto abaixo.',
  commentsListAria: 'Comentários',
  editedSuffix: ' (editado)',
  editCommentButton: 'Editar',
  deleteCommentButton: 'Excluir',
  editCommentLabelSr: 'Editar comentário',
  saveButton: 'Salvar',
  writeCommentLabelSr: 'Escreva um comentário',
  writeCommentPlaceholder: 'Escreva um comentário...',
  deleteCommentSheetTitle: 'Excluir comentário',
  deleteCommentOtherDesc: 'Você está excluindo o comentário de {name} neste grupo.',
  deleteCommentOwnDesc: 'Essa ação remove o comentário permanentemente deste grupo.',
  deleteCommentConfirm: 'Excluir comentário',

  // Validation & notices & server action errors
  errCommentEmpty: 'Escreva um comentário antes de enviar.',
  errCommentEmptyOnSave: 'Escreva um comentário antes de salvar.',
  errCommentMax: 'O comentário pode ter no máximo {max} caracteres.',
  errSessionExpired: 'Sua sessão expirou. Entre novamente para continuar.',
  errInvalidReviewOrGroup: 'Avaliação ou grupo inválido.',
  errInvalidReaction: 'Reação inválida.',
  errReactionUpdateFailed: 'Não foi possível atualizar sua reação agora. Tente novamente.',
  errReactionRemoveFailed: 'Não foi possível remover sua reação agora. Tente novamente.',
  errReactionUnauthorized: 'Você não pode reagir a esta avaliação neste grupo.',
  errReactionSaveFailed: 'Não foi possível salvar sua reação agora. Tente novamente.',
  errCommentUnauthorized: 'Você não pode comentar nesta avaliação neste grupo.',
  errCommentRange: 'O comentário precisa ter entre 1 e 1000 caracteres.',
  errCommentPublishFailed: 'Não foi possível publicar seu comentário agora. Tente novamente.',
  commentPublishedNotice: 'Comentário publicado',
  errInvalidComment: 'Comentário inválido.',
  errCommentEditFailed: 'Não foi possível salvar a edição agora. Tente novamente.',
  errCommentEditOwnOnly: 'Você só pode editar seus próprios comentários.',
  commentUpdatedNotice: 'Comentário atualizado',
  errCommentDeleteFailed: 'Não foi possível excluir o comentário agora. Tente novamente.',
  errCommentDeleteUnauthorized: 'Você não tem permissão para excluir este comentário.',
  commentDeletedNotice: 'Comentário excluído',
} as const satisfies NamespaceCatalog;

export default social;

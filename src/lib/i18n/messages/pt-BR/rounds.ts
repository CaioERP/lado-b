import type { NamespaceCatalog } from '../../format';

const rounds = {
  // Metadata, loading & not-found
  metadataNotFound: 'Rodada não encontrada',
  metadataNumberOnly: 'Rodada {number}',
  metadataNumberWithGroup: 'Rodada {number} — {groupName}',
  loading: 'Carregando rodada…',
  notFoundHeading: 'Rodada não encontrada',
  notFoundDescription: 'Essa rodada não existe ou você não faz parte do grupo.',
  backToGroups: 'Voltar para grupos',
  backToGroup: 'Voltar para {name}',

  // Header & state labels
  heading: 'Rodada {number}',
  stateAwaitingPick: 'Aguardando escolha',
  stateClosed: 'Encerrada',
  fallbackPicker: 'um membro',
  youWord: 'você',
  youParen: '(você)',

  // Awaiting pick section
  pickSectionAria: 'Escolha do disco',
  awaitingPickHint: {
    one: 'Assim que o disco for escolhido, a rodada abre por 1 dia com as notas às cegas.',
    other: 'Assim que o disco for escolhido, a rodada abre por {count} dias com as notas às cegas.',
  },
  pickAlbumCta: 'Escolher disco',

  // Album header
  roundAlbumAria: 'Disco da rodada',
  coverAlt: 'Capa de {title}',
  openAlbumPage: 'Abrir página do disco',

  // Blind state
  blindSectionAria: 'Rodada às cegas',
  blindNotice: 'As notas ficam viradas até você publicar a sua ou a rodada fechar.',
  whoRatedHeading: 'Quem já avaliou',
  participationAria: 'Participação dos membros na rodada',
  legendRated: 'Já avaliou',
  legendPending: 'Ainda não',

  // Rating sheet
  rateButton: 'Avaliar',
  rateSheetTitle: 'Avaliar {title}',
  rateSheetDescription: 'Rodada {number} em {groupName}. Ao publicar, as notas dos amigos viram.',

  // Close early surface & button
  closeSectionAria: 'Encerrar rodada',
  closeEarlyHintAllRated:
    'Todo mundo já avaliou. Você pode encerrar a rodada agora para abrir a próxima.',
  closeEarlyHintOpen:
    'Rodada aberta. Você pode encerrar antes do prazo para revelar as notas para todo mundo.',
  closeEarlyButton: 'Encerrar rodada agora',
  closeEarlySheetTitle: 'Encerrar rodada agora?',
  closeEarlyConfirmButton: 'Encerrar e revelar',

  // Round summary stats & favorite track & pending members
  summaryHeading: 'Resumo da rodada',
  ratedOfTotal: '{rated} de {total} avaliaram',
  onlyOneScoreSoFar: 'Só 1 nota até agora',
  groupFavoriteTrackHeading: 'Faixa favorita do grupo',
  trackRatingsCount: {
    one: '1 avaliação',
    other: '{count} avaliações',
  },
  pendingOpenAria: 'Ainda não avaliaram',
  pendingClosedAria: 'Não avaliaram na rodada',
  pendingOpenHeading: 'Ainda faltam avaliar',
  pendingClosedHeading: 'Não avaliaram',
  noReviewsEmpty: 'Nenhuma avaliação foi publicada para este disco nesta rodada.',
  rateAlbumCta: 'Avaliar disco',

  // Domain helpers (src/lib/domain/round.ts)
  pickerTurnSelf: 'Sua vez de escolher',
  pickerTurnOther: 'Vez de {name} escolher',
  pickerTurnExpired: '{who} · prazo encerrado',
  pickerTurnDueIn: '{who} · prazo em {time}',
  pickerAwaitingSelf: 'Sua vez de escolher',
  pickerAwaitingOther: 'Escolha com {name}',
  pickedBySelf: 'Você escolheu',
  pickedByOther: 'Escolhido por {name}',
  blindMemberRated: '{name} já avaliou',
  blindMemberPending: '{name} ainda não',
  alreadyRatedOne: '{name} já avaliou',
  alreadyRatedFew: '{list} já avaliaram',
  alreadyRatedMany: '{first}, {second} e mais {rest} já avaliaram',
  listConjunction: ' e ',
  listMoreSuffix: '{list} e mais {rest}',
  closeConfirmNextSelf: ' e a vez de escolher passa para você',
  closeConfirmNextOther: ' e a vez de escolher passa para {name}',
  closeConfirmNextGeneric: ' e a vez de escolher passa para o próximo do rodízio',
  closeConfirmAllRated:
    'Todo mundo já avaliou. Ao encerrar, as notas são reveladas agora{nextClause}.',
  closeConfirmMissing: {
    one: 'Falta 1 nota: {names}. Ao encerrar, as notas são reveladas para todo mundo{nextClause}.',
    other:
      'Faltam {count} notas: {names}. Ao encerrar, as notas são reveladas para todo mundo{nextClause}.',
  },
  allRatedEarlySuffix: ' — ou agora, se você encerrar',
  allRatedSoon: 'Todo mundo avaliou. As notas serão reveladas em breve{earlySuffix}.',
  allRatedUnderOneMin:
    'Todo mundo avaliou. As notas serão reveladas em menos de 1 min{earlySuffix}.',
  allRatedWithin: 'Todo mundo avaliou. As notas serão reveladas em até {time}{earlySuffix}.',
  allRatedHours: {
    one: '1 hora',
    other: '{count} horas',
  },
  closedEarlyBySelf: 'Encerrada antes do prazo por você',
  closedEarlyByOther: 'Encerrada antes do prazo por {name}',
  closedEarlyGeneric: 'Encerrada antes do prazo',

  // Server action errors (src/lib/actions/round.ts)
  errSessionExpired: 'Sua sessão expirou. Entre novamente para continuar.',
  errInvalidGroup: 'Grupo inválido.',
  errInvalidRound: 'Rodada inválida.',
  errInvalidAlbum: 'Disco inválido.',
  errManageUnauthorized: 'Apenas dono e admins podem gerenciar as rodadas deste grupo.',
  errNotMember: 'Você não faz parte deste grupo.',
  errNotCurrentPicker: 'Não é a sua vez de escolher o disco desta rodada.',
  errPickerDeadlineExpired: 'O prazo para escolher acabou e a vez passou para o próximo membro.',
  errAlreadyPicked: 'Esta rodada já tem um disco escolhido.',
  errNotFound: 'Rodada não encontrada.',
  errAlbumNotFound: 'Disco não encontrado no catálogo.',
  errActiveRoundExists: 'Já existe uma rodada ativa neste grupo.',
  errGeneric: 'Não foi possível concluir agora. Tente novamente em instantes.',
  errCloseUnauthorized: 'Só quem escolheu o disco ou um admin do grupo pode encerrar a rodada.',
  errAlreadyClosed: 'Esta rodada já foi encerrada.',
  errNotOpenToClose: 'Esta rodada ainda não está aberta para encerrar.',
  errCloseFailed: 'Não foi possível encerrar a rodada agora. Tente novamente em instantes.',
  errOpenRoundFailed: 'Não foi possível abrir a rodada agora. Tente novamente.',
  errImportAlbumUnavailable: 'Não foi possível carregar este disco agora. Tente novamente.',
} as const satisfies NamespaceCatalog;

export default rounds;

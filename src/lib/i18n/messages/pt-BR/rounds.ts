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
  headerBackLink: '{groupName} · Rodada {number}',
  actionsMenuAria: 'Ações da rodada',
  menuAlbumPage: 'Página do disco',
  menuHowItWorks: 'Como funciona a rodada',
  chipAwaitingPick: 'esperando escolha',
  chipClosed: 'fechada',
  chipOpen: 'aberta',
  chipOpenClosesIn: 'aberta · fecha em {time}',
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
  blindNotice: 'As notas ficam viradas até você publicar a sua.',
  participationAria: 'Participação dos membros na rodada',
  blindMemberRatedAccessible: '{name}, já avaliou',
  blindMemberPendingAccessible: '{name}, ainda não avaliou',
  listenButton: 'Ouvir',
  streamingServicesAria: 'Onde ouvir este disco',
  tracksHeading: 'Faixas',
  tracksSeeAll: 'Ver todas as {count}',
  tracksShowLess: 'Mostrar menos',
  discHeading: 'Disco {number}',

  // Rating sheet
  rateButton: 'Avaliar',
  rateSheetTitle: 'Avaliar {title}',
  rateSheetDescription: 'Rodada {number} em {groupName}. Ao publicar, você vê as notas dos amigos.',

  // Close early sheet & actions
  closeEarlyButton: 'Encerrar rodada agora',
  revealNowButton: 'Revelar agora',
  closeEarlySheetTitle: 'Encerrar rodada agora?',
  closeEarlyConfirmButton: 'Encerrar e revelar',

  // Group card, face ruler, favorite track & desktop rail
  ratedOfTotal: '{rated} de {total} avaliaram',
  ratedShortOfTotal: '{rated} de {total}',
  missingMembers: {
    one: 'falta {names}',
    other: 'faltam {names}',
  },
  onlyOneScoreSoFar: 'Só 1 nota até agora',
  onlyYourScoreSoFar: 'Só a sua nota até agora',
  groupFavoriteTrackHeading: 'Faixa favorita do grupo',
  trackRatingsCount: {
    one: '1 avaliação',
    other: '{count} avaliações',
  },
  faceRulerAria: 'Distribuição das notas na rodada',
  faceRulerListAria: 'Notas da rodada em {group}',
  faceRulerItemLabel: '{name}, {score}',
  faceRulerViewerItemLabel: '{name} (você), {score}',
  railAria: 'Detalhes da rodada',
  railPendingHeading: 'Quem falta',
  railPendingListAria: 'Membros que ainda não avaliaram',
  railAllRated: 'Todo mundo já avaliou',
  railTracksHeading: 'Faixas',
  railTracksListAria: 'Faixas do disco da rodada',
  railTrackAvgSr: {
    one: 'Média do grupo {avg} em 1 avaliação',
    other: 'Média do grupo {avg} em {count} avaliações',
  },
  railFavoriteTrackBadge: 'Favorita',
  railFavoriteTrackSr: 'Faixa favorita do grupo',
  noReviewsEmpty: 'Nenhuma avaliação foi publicada para este disco nesta rodada.',
  rateAlbumCta: 'Avaliar disco',
  missedDeadlineNotice: 'Você não deu nota nesta rodada. Ainda dá para avaliar o disco.',
  missedDeadlineAria: 'Avaliar disco após o prazo',
  nextRoundYourTurnLead: 'Sua vez de escolher o disco da rodada {number}',
  nextRoundYourTurnAction: 'Escolher disco',
  nextRoundOtherTurnLead: 'Próxima: vez de {name}',
  nextRoundWaitingPickLead: 'Próxima rodada esperando a escolha',
  nextRoundStartedLead: 'A rodada {number} já começou',
  nextRoundViewAction: 'Ver rodada {number}',
  nextRoundPredictedSelf: 'Próxima: sua vez',
  nextRoundPredictedOther: 'Próxima: vez de {name}',
  shareCardTitle: 'Rodada {number} · {groupName}',
  shareCardText: '{groupName} ouviu {albumTitle} na rodada {number}. Olha o resultado:',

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

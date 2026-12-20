import type { NamespaceCatalog } from '../../format';

const groups = {
  // Metadata & loading & not-found
  metadataTitle: 'Grupos',
  metadataGroupFallback: 'Grupo',
  metadataNotFound: 'Grupo não encontrado',
  metadataSettingsTitle: 'Configurações do grupo',
  metadataSettingsForGroup: 'Configurações — {name}',
  metadataRetroTitle: 'Retrospectiva do grupo',
  metadataRetroForGroup: 'Retrospectiva · {name}',
  loadingList: 'Carregando grupos…',
  loadingDetail: 'Carregando grupo…',
  loadingSettings: 'Carregando configurações do grupo…',
  loadingRetro: 'Carregando retrospectiva do grupo…',
  notFoundHeading: 'Grupo não encontrado',
  notFoundDescription:
    'Esse grupo não existe ou você não faz parte dele. Peça um link de convite para quem administra o grupo.',
  backToGroups: 'Voltar para grupos',
  backToGroup: 'Voltar para {name}',

  // Groups list page
  heading: 'Grupos',
  subtitle: 'Grupos privados para ouvir discos e comparar notas com amigos.',
  limitBanner:
    'Você chegou ao limite de {max} grupos. Saia de um grupo para criar ou entrar em outro.',
  emptyList: 'Nenhum grupo ainda. Crie um e chame os amigos.',
  yourGroupsAria: 'Seus grupos',
  groupsListAria: 'Lista de grupos',

  // Create group sheet
  createButton: 'Criar grupo',
  createSheetTitle: 'Criar grupo',
  createSheetDescription:
    'Escolha um nome para o grupo. Depois você pode gerar um link de convite para os amigos.',
  groupNameLabel: 'Nome do grupo',
  groupNamePlaceholder: 'Ex.: Domingo de Disco',
  groupNameHint: 'Até {max} caracteres.',
  limitShort: 'Você chegou ao limite de {max} grupos.',

  // Group header & actions
  justCreatedStatus: 'Grupo criado',
  addAlbumCta: 'Indicar disco',
  manageMenuAria: 'Gerenciar grupo',
  manageInvite: 'Convidar',
  manageSettings: 'Configurações',

  // Group tabs
  tabsAria: 'Seções do grupo',
  tabRounds: 'Rodadas',
  tabIndications: 'Indicações',
  tabRanking: 'Ranking',
  tabMembers: 'Membros',

  // Featured round card & rounds tab on group page
  featuredRoundAria: 'Rodada do grupo',
  roundNumberHeading: 'Rodada {number}',
  roundStatusYourPick: 'Rodada {number} · sua vez de escolher',
  roundStatusOtherPick: 'Rodada {number} · vez de {name} escolher',
  roundStatusYourRating: 'Rodada {number} · sua vez de avaliar',
  roundStatusRated: 'Rodada {number} · você já avaliou',
  roundStatusClosed: 'Rodada {number} · encerrada',
  pickDeadline: 'prazo em {time}',
  pickDeadlineExpired: 'prazo encerrado',
  awaitingPickStatus: 'Aguardando escolha',
  closedStatus: 'Encerrada',
  openBadge: 'Aberta',
  fallbackPicker: 'um membro',
  pickAlbumCta: 'Escolher o disco',
  pickedBy: 'Escolhido por {name}',
  pickedByYou: 'Escolhido por você',
  roundParticipationAria: 'Quem já avaliou a rodada',
  roundProgressShort: '{rated} de {members}',
  rateCta: 'Avaliar',
  viewProgressCta: 'Ver como está',
  viewRevealCta: 'Ver revelação',
  roundHelpAria: 'Como funciona a rodada',
  coverAlt: 'Capa de {title}',
  roundsEmptyBase: 'Nenhuma rodada ainda neste grupo.',
  roundsEmptyManagerHint: ' Inicie as rodadas nas configurações para começar o rodízio às cegas.',
  roundsEmptyMemberHint: ' Quem administra o grupo pode iniciar as rodadas a qualquer momento.',
  configureRoundsCta: 'Configurar rodadas',
  roundsSectionAria: 'Rodadas do grupo',
  roundsHistoryAria: 'Histórico de rodadas',
  albumNotPickedYet: 'Disco ainda não escolhido',
  pickerTurnShort: 'Vez de {name}',
  polemicaPill: 'Polêmica',

  // Indications tab (albums recommended outside rounds)
  albumsEmpty:
    'Nenhuma indicação ainda. Indique um disco para o grupo ouvir fora das rodadas e comparar notas.',
  albumsSectionAria: 'Indicações do grupo',
  albumsListAria: 'Discos indicados ao grupo',
  indicatedBy: '{name} indicou',
  indicatedByYou: 'Você indicou',
  indicatedByUnknown: 'Indicado ao grupo',
  editAlbumsAria: 'Editar lista de indicações do grupo',
  doneEditingAlbumsAria: 'Concluir edição das indicações do grupo',
  albumRemovedNotice: '"{title}" removido do grupo',
  removeAlbumAria: 'Remover {title} do grupo',
  yourScoreLabel: 'sua nota',
  removeAlbumSheetTitle: 'Remover disco do grupo?',
  removeAlbumSheetDescription:
    '"{title}" sairá da lista do grupo. As avaliações individuais de cada membro continuam salvas nos perfis.',
  removeAlbumConfirm: 'Remover disco',

  // Ranking tab: match, then awards, then the recap link
  rankingSectionAria: 'Ranking do grupo',
  matchHeading: 'Match',
  awardsHeading: 'Prêmios',
  retrospectiveCta: 'Ver retrospectiva',
  matchRankingAria: 'Ranking de matches do grupo',
  matchEmpty:
    'Nenhuma dupla do grupo tem 3 discos avaliados em comum ainda. Avaliem os discos da lista para destravar o ranking de matches.',
  yourMatchesHeading: 'Seus matches no grupo',
  allPairsHeading: 'Ranking de todas as duplas',
  pairNames: '{first} e {second}',
  youBadge: 'Você',
  confidencePreliminar: 'Preliminar',
  confidenceConfiavel: 'Confiável',
  confidenceSolido: 'Sólido',
  commonAlbumsCount: {
    one: '1 disco em comum',
    other: '{count} discos em comum',
  },

  // Awards tab (GroupAwardsSection)
  awardsSectionAria: 'Prêmios da temporada',
  seasonLabel: 'Temporada T{quarter} {year}',
  seasonShortLabel: 'T{quarter} {year}',
  seasonQuarter1Range: 'jan – mar',
  seasonQuarter2Range: 'abr – jun',
  seasonQuarter3Range: 'jul – set',
  seasonQuarter4Range: 'out – dez',
  seasonRangeSubtitle: '{range} {year} · trimestres civis no horário de Brasília',
  seasonPickerAria: 'Escolher temporada',
  awardsEmpty:
    'Ainda não há avaliações suficientes em {season} para fechar os prêmios. Os prêmios aparecem quando os membros somam pelo menos 3 avaliações no grupo dentro do trimestre.',
  addAlbumToGroupCta: 'Indicar disco ao grupo',
  awardsWinnersAria: 'Vencedores da {season}',
  youParen: '(você)',
  awardMaoAbertaTitle: 'Mão aberta',
  awardMaoAbertaDesc: 'Maior média nas avaliações do grupo na temporada.',
  awardOuvidoExigenteTitle: 'Ouvido exigente',
  awardOuvidoExigenteDesc: 'Menor média nas avaliações do grupo na temporada.',
  awardDoContraTitle: 'Do contra',
  awardDoContraDesc: 'Maior distância média em relação ao grupo nos discos em comum.',
  awardMaisPontualTitle: 'Mais pontual',
  awardMaisPontualDesc: 'Avaliou as rodadas mais rápido depois da abertura.',
  awardProfetaTitle: 'Profeta',
  awardProfetaDesc: 'Escolheu os discos de rodada com a maior média do grupo.',
  awardMaratonistaTitle: 'Maratonista',
  awardMaratonistaDesc: 'Mais discos do grupo avaliados na temporada.',
  awardMetricAvgAlbums: {
    one: 'média {avg} em 1 disco',
    other: 'média {avg} em {count} discos',
  },
  awardMetricDiffAlbums: {
    one: '±{diff} pts da média em 1 disco',
    other: '±{diff} pts da média em {count} discos',
  },
  awardMetricFastRounds: {
    one: '{duration} após abrir (1 rodada)',
    other: '{duration} após abrir ({count} rodadas)',
  },
  awardMetricAvgRounds: {
    one: 'média {avg} em 1 rodada',
    other: 'média {avg} em {count} rodadas',
  },
  awardMetricRatedAlbums: {
    one: '1 disco avaliado',
    other: '{count} discos avaliados',
  },
  awardDurationMinutes: '{count} min',
  awardDurationHours: '{value}h',
  awardDurationDays: '{value} dias',

  // Members tab
  membersSectionAria: 'Membros do grupo',
  membersListAria: 'Lista de membros',
  memberRemovedNotice: '{name} removido do grupo',
  memberNowAdminNotice: '{name} agora é admin',
  memberNowMemberNotice: '{name} agora é membro',
  ownershipTransferredNotice: 'Propriedade transferida para {name}',
  removeMemberSheetTitle: 'Remover {name}?',
  removeMemberSheetDesc:
    '{name} vai perder acesso ao grupo "{groupName}". Para voltar, precisará de um novo link de convite.',
  removeMemberConfirm: 'Remover membro',
  makeAdminSheetTitle: 'Tornar {name} admin?',
  removeAdminSheetTitle: 'Remover papel de admin de {name}?',
  makeAdminSheetDesc:
    'Admins podem gerar e revogar convites, editar configurações e remover membros comuns.',
  removeAdminSheetDesc: '{name} continua no grupo como membro comum.',
  makeAdminButton: 'Tornar admin',
  removeAdminButton: 'Remover admin',
  transferOwnerSheetTitle: 'Transferir dono para {name}?',
  transferOwnerSheetDesc: '{name} passará a ser dono de "{groupName}" e você passará a ser admin.',
  transferOwnerButton: 'Transferir dono',
  leaveGroupSheetTitle: 'Sair de {groupName}?',
  leaveGroupOwnerTransferDesc:
    'Como você é dono do grupo, {name} (membro mais antigo) vai assumir como dono.',
  leaveGroupOwnerLastDesc:
    'Você é a única pessoa restante neste grupo. Ao sair, o grupo e a lista de discos serão excluídos permanentemente.',
  leaveGroupMemberDesc:
    'Você perderá acesso a este grupo e só poderá voltar com um novo link de convite.',
  leaveGroupButton: 'Sair do grupo',

  // Settings page & forms
  settingsHeading: 'Configurações',
  groupDetailsHeading: 'Dados do grupo',
  groupDetailsDesc: 'Altere o nome exibido para os membros do grupo.',
  groupNameSavedNotice: 'Nome do grupo salvo',
  saveSettingsButton: 'Salvar configurações',

  // Invite manager
  invitesHeading: 'Convites',
  invitesDesc:
    'Gere links exclusivos para chamar amigos. Quem ainda não tem conta cria o perfil e entra direto no grupo.',
  inviteExpiryLabel: 'Validade',
  inviteExpiryOption: {
    one: '1 dia',
    other: '{count} dias',
  },
  inviteMaxUsesLabel: 'Limite de usos',
  createInviteButton: 'Criar link de convite',
  inviteCreatedNotice: 'Link de convite criado',
  copyLinkError: 'Não foi possível copiar automaticamente. Selecione e copie o link manualmente.',
  linkCopiedNotice: 'Link copiado',
  copyLinkButton: 'Copiar link',
  shareInviteTitle: 'Convite para {groupName} no Lado B',
  shareInviteText: 'Entra no grupo {groupName} no Lado B pra avaliar discos junto:',
  shareButton: 'Compartilhar',
  revokeButton: 'Revogar',
  inviteRevokedNotice: 'Convite revogado',
  noActiveInvites: 'Nenhum link de convite ativo no momento.',
  activeInvitesAria: 'Links de convite ativos',
  revokeInviteSheetTitle: 'Revogar convite?',
  revokeInviteSheetDesc:
    'Quem tentar abrir esse link não vai mais conseguir entrar no grupo. Quem já entrou continua membro normalmente.',
  revokeInviteConfirm: 'Revogar convite',

  // Rounds settings section
  roundsSettingsHeading: 'Rodadas',
  roundsSettingsDesc:
    'Um membro escolhe o disco da vez e as notas ficam às cegas até cada pessoa avaliar ou o prazo fechar.',
  roundsActiveTitle: 'Rodadas ativas',
  roundsInactiveTitle: 'Rodadas desativadas',
  roundsActiveDesc: 'Ao fechar uma rodada, a próxima abre automaticamente seguindo o rodízio.',
  roundsInactiveWithOpenDesc:
    'A Rodada {number} segue aberta até o prazo, mas nenhuma nova rodada será criada.',
  roundsInactiveDefaultDesc:
    'Inicie as rodadas para abrir a primeira escolha seguindo a ordem do rodízio.',
  openRoundLink: 'Abrir Rodada {number}',
  pauseRoundsButton: 'Pausar rodadas',
  startRoundsButton: 'Iniciar rodadas',
  roundsStartedNotice: 'Rodadas iniciadas',
  roundsPausedWithOpenNotice: 'Rodadas pausadas. A rodada aberta termina no prazo normal.',
  roundsPausedNotice: 'Rodadas pausadas',
  roundsConfigSavedNotice: 'Regras das rodadas salvas',
  roundDurationLabel: 'Duração da rodada (dias)',
  roundDurationHint: 'De {min} a {max} dias (padrão: 7).',
  pickerTimeoutLabel: 'Prazo para escolher o disco (horas)',
  pickerTimeoutHint: 'De {min} a {max} horas (padrão: 48).',
  saveRoundsConfigButton: 'Salvar regras das rodadas',
  rotationOrderHeading: 'Ordem do rodízio',
  pauseRoundsSheetTitle: 'Pausar rodadas?',
  pauseRoundsSheetWithOpenDesc:
    'Nenhuma nova rodada será criada. A rodada aberta continua valendo até o prazo normal.',
  pauseRoundsSheetDefaultDesc:
    'Nenhuma nova rodada será criada. Se houver uma escolha em aberto sem disco, ela será encerrada.',

  // Delete group section
  deleteGroupHeading: 'Excluir grupo',
  deleteGroupDesc:
    'Remove o grupo, seus convites e a lista de discos do grupo permanentemente. As avaliações individuais de cada membro continuam nos perfis.',
  deleteGroupButton: 'Excluir grupo',
  deleteGroupSheetTitle: 'Excluir grupo permanentemente?',
  deleteGroupSheetDesc:
    'Essa ação não pode ser desfeita. Digite "{groupName}" abaixo para confirmar.',
  deleteGroupMismatchError: 'Digite "{groupName}" exatamente para confirmar.',
  deleteGroupConfirmButton: 'Confirmar exclusão',

  // Domain helpers (src/lib/domain/group.ts)
  roleOwner: 'Dono',
  roleAdmin: 'Admin',
  roleMember: 'Membro',
  errGroupNameEmpty: 'Dê um nome para o grupo.',
  errGroupNameMax: 'O nome do grupo pode ter no máximo {max} caracteres.',
  errAlbumNoteMax: 'A mensagem pode ter no máximo {max} caracteres.',
  errRoundDurationRange: 'A duração da rodada deve ficar entre {min} e {max} dias.',
  errPickerTimeoutRange: 'O prazo para escolher o disco deve ficar entre {min} e {max} horas.',
  errInviteExpiryInvalid: 'Escolha uma validade de 1, 7 ou 30 dias.',
  errInviteMaxUsesRange: 'O limite de usos deve ficar entre {min} e {max}.',
  inviteExpiryUnavailable: 'Validade indisponível',
  inviteExpired: 'Expirado',
  inviteExpiresUnderOneHour: 'Expira em menos de 1 hora',
  inviteExpiresHours: {
    one: 'Expira em 1 hora',
    other: 'Expira em {count} horas',
  },
  inviteExpiresDays: {
    one: 'Expira em 1 dia',
    other: 'Expira em {count} dias',
  },
  inviteUses: {
    one: '{uses} de 1 uso',
    other: '{uses} de {count} usos',
  },
  albumCountZero: 'Nenhum disco ainda',
  albumCount: {
    one: '1 disco',
    other: '{count} discos',
  },
  ratedProgress: '{rated} de {members} avaliaram',

  // Server action errors (src/lib/actions/group.ts)
  errSessionExpired: 'Sua sessão expirou. Entre novamente para continuar.',
  errUserGroupLimit:
    'Você já participa de {max} grupos. Saia de um grupo para criar ou entrar em outro.',
  errGroupFull: 'Este grupo já atingiu o limite de 20 membros.',
  errGroupNameRange: 'O nome do grupo precisa ter entre 1 e 40 caracteres.',
  errNotAuthorized: 'Você não tem permissão para fazer essa alteração neste grupo.',
  errCannotRemoveOwner: 'Não é possível remover quem é dono do grupo.',
  errCannotRemoveSelf: 'Para sair do grupo, use a opção "Sair do grupo".',
  errTargetNotMember: 'Essa pessoa não faz mais parte do grupo.',
  errNotMember: 'Você não faz mais parte deste grupo.',
  errAlreadyOwner: 'Você já é dono deste grupo.',
  errCannotChangeRole: 'Não foi possível alterar o papel dessa pessoa.',
  errGeneric: 'Não foi possível concluir agora. Tente novamente em instantes.',
  errInvalidGroup: 'Grupo inválido.',
  errInvalidInvite: 'Convite inválido.',
  errInvalidData: 'Dados inválidos.',
  errInvalidRole: 'Papel inválido.',
  errInvalidGroupOrAlbum: 'Grupo ou disco inválido.',
  errInvalidAlbum: 'Disco inválido.',
  errCreateInviteUnauthorized: 'Apenas dono e admins podem criar convites.',
  errCreateInviteFailed: 'Não foi possível criar o link de convite agora. Tente novamente.',
  errRevokeInviteFailed: 'Não foi possível revogar o convite agora. Tente novamente.',
  errInviteAlreadyRevoked: 'Esse convite já foi revogado ou não foi encontrado.',
  errEditGroupUnauthorized: 'Você não tem permissão para editar este grupo.',
  errGroupNotFound: 'Grupo não encontrado.',
  errDeleteGroupUnauthorized: 'Apenas quem é dono pode excluir o grupo.',
  errDeleteGroupMismatch: 'Digite "{groupName}" exatamente para confirmar a exclusão.',
  errDeleteGroupFailed: 'Não foi possível excluir o grupo agora. Tente novamente.',
  errAddAlbumNotMember: 'Você precisa fazer parte do grupo para adicionar discos.',
  errAddAlbumFailed: 'Não foi possível adicionar o disco agora. Tente novamente.',
  errAddDeezerAlbumFailed: 'Não foi possível adicionar o disco ao grupo agora. Tente novamente.',
  errRemoveAlbumFailed: 'Não foi possível remover o disco agora. Tente novamente.',
  errRemoveAlbumUnauthorized:
    'Apenas quem adicionou o disco ou quem administra o grupo pode removê-lo.',
  errImportAlbumNotFound: 'Disco não encontrado no catálogo.',
  errImportAlbumUnavailable: 'Não foi possível carregar este disco agora. Tente novamente.',

  // Desktop right rail on the group page
  railAria: 'Rodada e match no grupo',
  railRoundHeading: 'Rodada {number}',
  railMembersAria: 'Quem já avaliou a rodada {number}',
  railMemberRated: 'avaliou',
  railMemberPending: 'falta',
  railMemberYou: 'você',
  railMatchHeading: 'Seu match aqui',
  railMatchListAria: 'Seus maiores matches no grupo',
  railMatchSeeAll: 'Ver ranking',
} as const satisfies NamespaceCatalog;

export default groups;

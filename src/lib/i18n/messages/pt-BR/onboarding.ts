import type { NamespaceCatalog } from '../../format';

const onboarding = {
  metadataTitle: 'Escolha seu @username',
  heading: 'Escolha seu @username',
  subtitle:
    'É assim que seus amigos encontram seu perfil no Lado B. Preparamos uma sugestão, mas você pode trocar quando quiser.',
  usernameLabel: 'Seu @username',
  usernamePlaceholder: 'seu_nome',
  usernameHint: 'De 3 a 20 caracteres: letras minúsculas, números, ponto (.) ou sublinhado (_).',
  continueButton: 'Continuar',
  signOutButton: 'Sair da conta',
  usernameErrEmpty: 'Escolha um nome de usuário.',
  usernameErrTooShort: 'Use pelo menos {min} caracteres.',
  usernameErrTooLong: 'Use no máximo {max} caracteres.',
  usernameErrInvalidChars: 'Use apenas letras minúsculas, números, ponto (.) ou sublinhado (_).',
  usernameErrReserved: 'Esse nome é reservado pelo Lado B. Escolha outro.',
  usernameErrTaken: 'Esse @username já está em uso. Escolha outro.',
  usernameErrFormatRange:
    'Use apenas letras minúsculas, números, ponto (.) ou sublinhado (_), entre 3 e 20 caracteres.',
  inviteMetadataTitle: 'Convite para grupo',
  inviteUnavailableTitle: 'Convite indisponível',
  inviteUnavailableBody:
    'Não foi possível carregar este convite agora. Tente novamente em instantes.',
  inviteMemberFallback: 'Membro',
  inviteFriendFallback: 'Um amigo',
  inviteInvitedYouPrefix: 'te chamou para',
  inviteMemberCount: {
    one: '1 membro',
    other: '{count} membros',
  },
  inviteAlreadyMemberBody: 'Você já faz parte deste grupo.',
  inviteOpenGroupButton: 'Abrir grupo',
  inviteGoToGroups: 'Ir para meus grupos',
  inviteGoToLogin: 'Ir para o login',
  inviteJoinGroupButton: 'Entrar no grupo',
  inviteJoinHint: 'Ao entrar, você vê os discos e avaliações dos membros deste grupo.',
  inviteSignInToAccept: 'Entrar para aceitar',
  inviteNoAccountHint:
    'Ainda sem conta? Entre com Google, escolha seu @username e volte direto para cá.',
  inviteBackToGroups: 'Voltar para grupos',
  invitePrivacyLink: 'Privacidade e termos',
  inviteStateAlreadyMember: 'Você já faz parte deste grupo',
  inviteStateActive: 'Convite ativo',
  inviteStateNotFound: 'Convite não encontrado',
  inviteStateRevoked: 'Convite revogado',
  inviteStateExpired: 'Convite expirado',
  inviteStateMaxUsesReached: 'Limite de usos atingido',
  inviteStateGroupFull: 'Grupo lotado',
  inviteStateUserGroupLimitReached: 'Limite de grupos atingido',
  inviteDescNotFound:
    'Esse link não existe ou foi removido. Peça um novo convite para quem administra o grupo.',
  inviteDescRevoked: 'Esse convite foi revogado. Peça um novo link para quem administra o grupo.',
  inviteDescExpired:
    'Esse convite passou da validade. Peça um novo link para quem administra o grupo.',
  inviteDescMaxUsesReached:
    'Esse convite já atingiu o limite de usos. Peça um novo link para quem administra o grupo.',
  inviteDescGroupFull: 'Este grupo já chegou ao limite de {max} membros.',
  inviteDescUserGroupLimitReached:
    'Você já participa de {max} grupos. Saia de um grupo para entrar neste.',
  inviteAcceptProcessError: 'Não foi possível processar o convite agora. Tente novamente.',
  inviteAcceptJoinError: 'Não foi possível entrar no grupo agora. Tente novamente.',
  inviteAuthExpired: 'Sua sessão expirou. Entre novamente para continuar.',
} as const satisfies NamespaceCatalog;

export default onboarding;

import type { NamespaceCatalog } from '../../format';

const shell = {
  skipToMain: 'Pular para o conteúdo principal',
  homeAria: 'Lado B — Início',
  homeRailAria: 'Rodadas abertas e quem seguir',
  notificationsRailAria: 'Para fazer e avisos no celular',
  profileRailAria: 'Nesta página, números, match e gêneros',
  sideRailAria: 'Coluna lateral',
  backToHome: 'Voltar ao Início',
  visitorSignInAria: 'Lado B — Entrar',
  primaryNavAria: 'Navegação principal',
  navHome: 'Início',
  navGroups: 'Grupos',
  navSearch: 'Buscar',
  navQueue: 'Fila',
  navNotifications: 'Notificações',
  navProfile: 'Perfil',
  unreadSuffix: {
    one: 'não lida',
    other: 'não lidas',
  },
  pendingRoundsSuffix: {
    one: 'rodada aguardando sua nota',
    other: 'rodadas aguardando sua nota',
  },
  admin: 'Admin',
  privacyAndTerms: 'Privacidade e termos',
  signOut: 'Sair',
  footerFeedbackPrompt: 'Achou um bug ou tem uma ideia para o Lado B?',
  footerFeedbackLink: 'Conte no GitHub',
  footerOpenSource: 'Código aberto',
  footerHowItWorks: 'Como funciona',
  visitorSignIn: 'Entrar',
  visitorFooterTagline: 'Avalie discos com amigos e descubra quem tem o mesmo gosto no Lado B.',
  visitorFooterSignIn: 'Entrar no Lado B',
  visitorFooterFeedback: 'Bugs e ideias',
} as const satisfies NamespaceCatalog;

export default shell;

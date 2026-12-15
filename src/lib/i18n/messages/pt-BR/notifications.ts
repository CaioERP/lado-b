import type { NamespaceCatalog } from '../../format';

const notifications = {
  metadataTitle: 'Notificações',
  heading: 'Notificações',
  loading: 'Carregando notificações…',
  empty:
    'Nenhuma notificação ainda. Quando alguém reagir, comentar, seguir você ou abrir uma rodada nos seus grupos, tudo aparece aqui.',
  viewGroupsCta: 'Ver grupos',
  unreadCount: {
    one: '1 não lida',
    other: '{count} não lidas',
  },
  markAllReadButton: 'Marcar todas como lidas',
  allMarkedReadNotice: 'Todas as notificações foram marcadas como lidas',
  sectionListAria: 'Notificações — {label}',
  unreadSr: 'Não lida',
  timeGroupToday: 'Hoje',
  timeGroupThisWeek: 'Esta semana',
  timeGroupEarlier: 'Antes',
  errInvalidNotification: 'Notificação inválida.',
  errMarkReadFailed: 'Não foi possível marcar a notificação como lida.',
  errMarkAllReadFailed: 'Não foi possível marcar as notificações como lidas agora.',
} as const satisfies NamespaceCatalog;

export default notifications;

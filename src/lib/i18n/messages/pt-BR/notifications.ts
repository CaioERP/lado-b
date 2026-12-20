import type { NamespaceCatalog } from '../../format';

const notifications = {
  metadataTitle: 'Notificações',
  heading: 'Notificações',
  preferencesAria: 'Preferências de avisos',
  loading: 'Carregando notificações…',
  empty:
    'Aqui chegam a sua vez de escolher, as rodadas que esperam a sua nota, reações, comentários, menções e indicações dos seus grupos.',
  activityEmpty: 'Nenhuma atividade recente ainda.',
  viewGroupsCta: 'Ver grupos',
  todoHeading: 'Para fazer',
  todoListAria: 'Tarefas pendentes',
  todoPickLine: 'Sua vez de escolher em {group} · {deadline}',
  todoPickLineNoDeadline: 'Sua vez de escolher em {group}',
  todoPickDeadlineIn: 'prazo em {time}',
  todoPickDeadlineExpired: 'prazo encerrado',
  todoPickCta: 'Escolher',
  todoRateLine: 'Falta a sua nota · {album} · fecha em {time}',
  todoRateLineNoDeadline: 'Falta a sua nota · {album}',
  todoRateCta: 'Avaliar',
  todoTagLine: '{name} acha que você vai gostar de {album}',
  todoTagCta: 'Quero ouvir',
  todoTagAddedNotice: '{album} foi para a sua Fila',
  activityHeading: 'Atividade',
  unreadCount: {
    one: '1 não lida',
    other: '{count} não lidas',
  },
  markAllReadButton: 'Marcar como lidas',
  allMarkedReadNotice: 'Todas as notificações foram marcadas como lidas',
  sectionListAria: 'Notificações — {label}',
  unreadSr: 'Não lida',
  timeGroupToday: 'Hoje',
  timeGroupThisWeek: 'Esta semana',
  timeGroupEarlier: 'Antes',
  loadMoreButton: 'Ver mais',
  loadingMoreButton: 'Carregando…',
  followBackButton: 'Seguir de volta',
  followingBackLabel: 'Seguindo',
  roundGroupedRevealedTitle: 'Rodada {number} · {group} · notas reveladas',
  roundGroupedRevealedTitleNoNumber: '{group} · notas reveladas',
  roundOpenedToday: 'abriu hoje',
  roundOpenedYesterday: 'abriu ontem',
  roundOpenedOnWeekdayMasc: 'abriu no {weekday}',
  roundOpenedOnWeekdayFem: 'abriu na {weekday}',
  roundOpenedOnDate: 'abriu em {date}',
  commentGroupedTwoOwn: '{first} e {second} comentaram na sua avaliação de {album}',
  commentGroupedTwoOtherWithAuthor:
    '{first} e {second} comentaram na avaliação de {author} sobre {album}',
  commentGroupedTwoOtherGeneric: '{first} e {second} comentaram numa avaliação de {album}',
  commentGroupedManyOwn: {
    one: '{first}, {second} e mais 1 pessoa comentaram na sua avaliação de {album}',
    other: '{first}, {second} e mais {count} pessoas comentaram na sua avaliação de {album}',
  },
  commentGroupedManyOtherWithAuthor: {
    one: '{first}, {second} e mais 1 pessoa comentaram na avaliação de {author} sobre {album}',
    other:
      '{first}, {second} e mais {count} pessoas comentaram na avaliação de {author} sobre {album}',
  },
  commentGroupedManyOtherGeneric: {
    one: '{first}, {second} e mais 1 pessoa comentaram numa avaliação de {album}',
    other: '{first}, {second} e mais {count} pessoas comentaram numa avaliação de {album}',
  },
  commentGroupedSameActorOwn: '{actor} comentou {count} vezes na sua avaliação de {album}',
  commentGroupedSameActorOtherWithAuthor:
    '{actor} comentou {count} vezes na avaliação de {author} sobre {album}',
  commentGroupedSameActorOtherGeneric: '{actor} comentou {count} vezes numa avaliação de {album}',
  railPhoneAlertsHeading: 'Avisos no celular',
  railPhoneAlertsOff:
    'Desativados. Ative para receber avisos de rodadas, comentários e menções mesmo com o app fechado.',
  railPhoneAlertsAllOn: {
    one: 'Ativos em 1 aparelho · todos os avisos ligados.',
    other: 'Ativos em {count} aparelhos · todos os avisos ligados.',
  },
  railPhoneAlertsPartial: {
    one: 'Ativos em 1 aparelho · {enabled} de {total} avisos ligados.',
    other: 'Ativos em {count} aparelhos · {enabled} de {total} avisos ligados.',
  },
  railPhoneAlertsAdjustCta: 'Ajustar',
  errInvalidNotification: 'Notificação inválida.',
  errMarkReadFailed: 'Não foi possível marcar a notificação como lida.',
  errMarkAllReadFailed: 'Não foi possível marcar as notificações como lidas agora.',
  errLoadMoreFailed: 'Não foi possível carregar notificações mais antigas agora.',
} as const satisfies NamespaceCatalog;

export default notifications;

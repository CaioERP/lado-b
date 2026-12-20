import type { MessageShape } from '../../format';
import type ptNotifications from '../pt-BR/notifications';

const notifications = {
  metadataTitle: 'Notifications',
  heading: 'Notifications',
  preferencesAria: 'Notification preferences',
  loading: 'Loading notifications…',
  empty:
    'This is where your turn to pick, rounds waiting for your score, reactions, comments, mentions, and group recommendations show up.',
  activityEmpty: 'No recent activity yet.',
  viewGroupsCta: 'View groups',
  todoHeading: 'To do',
  todoListAria: 'Pending tasks',
  todoPickLine: 'Your turn to pick in {group} · {deadline}',
  todoPickLineNoDeadline: 'Your turn to pick in {group}',
  todoPickDeadlineIn: 'due in {time}',
  todoPickDeadlineExpired: 'deadline passed',
  todoPickCta: 'Pick',
  todoRateLine: 'Needs your score · {album} · closes in {time}',
  todoRateLineNoDeadline: 'Needs your score · {album}',
  todoRateCta: 'Rate',
  todoTagLine: '{name} thinks you’ll like {album}',
  todoTagCta: 'Want to listen',
  todoTagAddedNotice: '{album} added to your Queue',
  activityHeading: 'Activity',
  unreadCount: {
    one: '1 unread',
    other: '{count} unread',
  },
  markAllReadButton: 'Mark as read',
  allMarkedReadNotice: 'All notifications marked as read',
  sectionListAria: 'Notifications — {label}',
  unreadSr: 'Unread',
  timeGroupToday: 'Today',
  timeGroupThisWeek: 'This week',
  timeGroupEarlier: 'Earlier',
  loadMoreButton: 'Load more',
  loadingMoreButton: 'Loading…',
  followBackButton: 'Follow back',
  followingBackLabel: 'Following',
  roundGroupedRevealedTitle: 'Round {number} · {group} · scores revealed',
  roundGroupedRevealedTitleNoNumber: '{group} · scores revealed',
  roundOpenedToday: 'opened today',
  roundOpenedYesterday: 'opened yesterday',
  roundOpenedOnWeekdayMasc: 'opened {weekday}',
  roundOpenedOnWeekdayFem: 'opened {weekday}',
  roundOpenedOnDate: 'opened {date}',
  commentGroupedTwoOwn: '{first} and {second} commented on your review of {album}',
  commentGroupedTwoOtherWithAuthor:
    '{first} and {second} commented on {author}’s review of {album}',
  commentGroupedTwoOtherGeneric: '{first} and {second} commented on a review of {album}',
  commentGroupedManyOwn: {
    one: '{first}, {second}, and 1 other commented on your review of {album}',
    other: '{first}, {second}, and {count} others commented on your review of {album}',
  },
  commentGroupedManyOtherWithAuthor: {
    one: '{first}, {second}, and 1 other commented on {author}’s review of {album}',
    other: '{first}, {second}, and {count} others commented on {author}’s review of {album}',
  },
  commentGroupedManyOtherGeneric: {
    one: '{first}, {second}, and 1 other commented on a review of {album}',
    other: '{first}, {second}, and {count} others commented on a review of {album}',
  },
  commentGroupedSameActorOwn: '{actor} commented {count} times on your review of {album}',
  commentGroupedSameActorOtherWithAuthor:
    '{actor} commented {count} times on {author}’s review of {album}',
  commentGroupedSameActorOtherGeneric: '{actor} commented {count} times on a review of {album}',
  railPhoneAlertsHeading: 'Phone alerts',
  railPhoneAlertsOff:
    'Off. Turn them on to get alerts for rounds, comments, and mentions even when the app is closed.',
  railPhoneAlertsAllOn: {
    one: 'Active on 1 device · all alerts on.',
    other: 'Active on {count} devices · all alerts on.',
  },
  railPhoneAlertsPartial: {
    one: 'Active on 1 device · {enabled} of {total} alerts on.',
    other: 'Active on {count} devices · {enabled} of {total} alerts on.',
  },
  railPhoneAlertsAdjustCta: 'Adjust',
  errInvalidNotification: 'Invalid notification.',
  errMarkReadFailed: 'Could not mark notification as read.',
  errMarkAllReadFailed: 'Could not mark notifications as read right now.',
  errLoadMoreFailed: 'Could not load older notifications right now.',
} as const satisfies MessageShape<typeof ptNotifications>;

export default notifications;

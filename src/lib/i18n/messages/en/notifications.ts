import type { MessageShape } from '../../format';
import type ptNotifications from '../pt-BR/notifications';

const notifications = {
  metadataTitle: 'Notifications',
  heading: 'Notifications',
  loading: 'Loading notifications…',
  empty:
    'No notifications yet. When someone reacts, comments, follows you, or opens a round in your groups, it will show up here.',
  viewGroupsCta: 'View groups',
  unreadCount: {
    one: '1 unread',
    other: '{count} unread',
  },
  markAllReadButton: 'Mark all as read',
  allMarkedReadNotice: 'All notifications marked as read',
  sectionListAria: 'Notifications — {label}',
  unreadSr: 'Unread',
  timeGroupToday: 'Today',
  timeGroupThisWeek: 'This week',
  timeGroupEarlier: 'Earlier',
  errInvalidNotification: 'Invalid notification.',
  errMarkReadFailed: 'Could not mark notification as read.',
  errMarkAllReadFailed: 'Could not mark notifications as read right now.',
} as const satisfies MessageShape<typeof ptNotifications>;

export default notifications;

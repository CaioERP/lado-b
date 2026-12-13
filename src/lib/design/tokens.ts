export const AVATAR_COLORS = [
  '#B9A6FF',
  '#7FB8FF',
  '#F4A6C6',
  '#FFB86B',
  '#FFE07A',
  '#7EE0B8',
  '#9AD1D4',
  '#D7F75B',
] as const;

export type AvatarColor = (typeof AVATAR_COLORS)[number];

import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config';
import { getTranslator } from '@/lib/i18n/messages';

export type GroupRole = 'owner' | 'admin' | 'member';

export type InviteInvalidReason =
  | 'not_found'
  | 'revoked'
  | 'expired'
  | 'max_uses_reached'
  | 'group_full'
  | 'user_group_limit_reached';

export const GROUP_NAME_MIN_LENGTH = 1;
export const GROUP_NAME_MAX_LENGTH = 40;
export const GROUP_MAX_MEMBERS = 20;
export const USER_MAX_GROUPS = 10;
export const GROUP_ALBUM_NOTE_MAX_LENGTH = 280;

export const ROUND_DURATION_MIN_DAYS = 1;
export const ROUND_DURATION_MAX_DAYS = 30;
export const ROUND_DURATION_DEFAULT_DAYS = 7;

export const PICKER_TIMEOUT_MIN_HOURS = 12;
export const PICKER_TIMEOUT_MAX_HOURS = 168;
export const PICKER_TIMEOUT_DEFAULT_HOURS = 48;

export const INVITE_EXPIRY_DAYS_OPTIONS = [1, 7, 30] as const;
export type InviteExpiryDays = (typeof INVITE_EXPIRY_DAYS_OPTIONS)[number];
export const INVITE_DEFAULT_EXPIRY_DAYS: InviteExpiryDays = 7;

export const INVITE_MAX_USES_MIN = 1;
export const INVITE_MAX_USES_MAX = 100;
export const INVITE_DEFAULT_MAX_USES = 20;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function parseGroupRole(raw: string | null | undefined): GroupRole {
  if (raw === 'owner' || raw === 'admin' || raw === 'member') {
    return raw;
  }
  return 'member';
}

export function getRoleLabel(role: GroupRole, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'groups');
  switch (role) {
    case 'owner':
      return t('roleOwner');
    case 'admin':
      return t('roleAdmin');
    case 'member':
      return t('roleMember');
  }
}

export function canManageGroup(role: GroupRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canDeleteGroup(role: GroupRole): boolean {
  return role === 'owner';
}

export function canRemoveMember(
  actorRole: GroupRole,
  targetRole: GroupRole,
  isSelf: boolean,
): boolean {
  if (isSelf || targetRole === 'owner') {
    return false;
  }
  if (actorRole === 'owner') {
    return true;
  }
  if (actorRole === 'admin') {
    return targetRole === 'member';
  }
  return false;
}

export function canChangeMemberRole(
  actorRole: GroupRole,
  targetRole: GroupRole,
  isSelf: boolean,
): boolean {
  return actorRole === 'owner' && !isSelf && targetRole !== 'owner';
}

export function canTransferOwnership(
  actorRole: GroupRole,
  targetRole: GroupRole,
  isSelf: boolean,
): boolean {
  return actorRole === 'owner' && !isSelf && targetRole !== 'owner';
}

export function canRemoveGroupAlbum(
  actorRole: GroupRole,
  addedBy: string | null,
  viewerId: string,
): boolean {
  if (canManageGroup(actorRole)) {
    return true;
  }
  return addedBy !== null && addedBy === viewerId;
}

export function validateGroupName(
  raw: string,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string> {
  const t = getTranslator(locale, 'groups');
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < GROUP_NAME_MIN_LENGTH) {
    return { ok: false, error: t('errGroupNameEmpty') };
  }
  if (trimmed.length > GROUP_NAME_MAX_LENGTH) {
    return {
      ok: false,
      error: t('errGroupNameMax', { max: GROUP_NAME_MAX_LENGTH }),
    };
  }
  return { ok: true, value: trimmed };
}

export function validateGroupAlbumNote(
  raw: string | null | undefined,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<string | null> {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }
  if (trimmed.length > GROUP_ALBUM_NOTE_MAX_LENGTH) {
    const t = getTranslator(locale, 'groups');
    return {
      ok: false,
      error: t('errAlbumNoteMax', { max: GROUP_ALBUM_NOTE_MAX_LENGTH }),
    };
  }
  return { ok: true, value: trimmed };
}

export interface GroupSettingsInput {
  name: string;
  roundDurationDays: number;
  pickerTimeoutHours: number;
}

export function validateGroupSettings(
  input: GroupSettingsInput,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<GroupSettingsInput> {
  const t = getTranslator(locale, 'groups');
  const nameResult = validateGroupName(input.name, locale);
  if (!nameResult.ok) {
    return nameResult;
  }

  const roundDays = Math.trunc(input.roundDurationDays);
  if (
    !Number.isFinite(input.roundDurationDays) ||
    roundDays !== input.roundDurationDays ||
    roundDays < ROUND_DURATION_MIN_DAYS ||
    roundDays > ROUND_DURATION_MAX_DAYS
  ) {
    return {
      ok: false,
      error: t('errRoundDurationRange', {
        min: ROUND_DURATION_MIN_DAYS,
        max: ROUND_DURATION_MAX_DAYS,
      }),
    };
  }

  const timeoutHours = Math.trunc(input.pickerTimeoutHours);
  if (
    !Number.isFinite(input.pickerTimeoutHours) ||
    timeoutHours !== input.pickerTimeoutHours ||
    timeoutHours < PICKER_TIMEOUT_MIN_HOURS ||
    timeoutHours > PICKER_TIMEOUT_MAX_HOURS
  ) {
    return {
      ok: false,
      error: t('errPickerTimeoutRange', {
        min: PICKER_TIMEOUT_MIN_HOURS,
        max: PICKER_TIMEOUT_MAX_HOURS,
      }),
    };
  }

  return {
    ok: true,
    value: {
      name: nameResult.value,
      roundDurationDays: roundDays,
      pickerTimeoutHours: timeoutHours,
    },
  };
}

export interface InviteConfigInput {
  expiryDays: number;
  maxUses: number;
}

export function validateInviteConfig(
  input: InviteConfigInput,
  locale: Locale = DEFAULT_LOCALE,
): ValidationResult<{ expiryDays: InviteExpiryDays; maxUses: number }> {
  const t = getTranslator(locale, 'groups');
  if (!(INVITE_EXPIRY_DAYS_OPTIONS as readonly number[]).includes(input.expiryDays)) {
    return { ok: false, error: t('errInviteExpiryInvalid') };
  }

  const maxUses = Math.trunc(input.maxUses);
  if (
    !Number.isFinite(input.maxUses) ||
    maxUses !== input.maxUses ||
    maxUses < INVITE_MAX_USES_MIN ||
    maxUses > INVITE_MAX_USES_MAX
  ) {
    return {
      ok: false,
      error: t('errInviteMaxUsesRange', {
        min: INVITE_MAX_USES_MIN,
        max: INVITE_MAX_USES_MAX,
      }),
    };
  }

  return {
    ok: true,
    value: {
      expiryDays: input.expiryDays as InviteExpiryDays,
      maxUses,
    },
  };
}

export function getInviteStateLabel(
  reason: InviteInvalidReason | null,
  alreadyMember: boolean,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'onboarding');
  if (alreadyMember) {
    return t('inviteStateAlreadyMember');
  }
  switch (reason) {
    case null:
      return t('inviteStateActive');
    case 'not_found':
      return t('inviteStateNotFound');
    case 'revoked':
      return t('inviteStateRevoked');
    case 'expired':
      return t('inviteStateExpired');
    case 'max_uses_reached':
      return t('inviteStateMaxUsesReached');
    case 'group_full':
      return t('inviteStateGroupFull');
    case 'user_group_limit_reached':
      return t('inviteStateUserGroupLimitReached');
  }
}

export function getInviteErrorDescription(
  reason: InviteInvalidReason,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'onboarding');
  switch (reason) {
    case 'not_found':
      return t('inviteDescNotFound');
    case 'revoked':
      return t('inviteDescRevoked');
    case 'expired':
      return t('inviteDescExpired');
    case 'max_uses_reached':
      return t('inviteDescMaxUsesReached');
    case 'group_full':
      return t('inviteDescGroupFull', { max: GROUP_MAX_MEMBERS });
    case 'user_group_limit_reached':
      return t('inviteDescUserGroupLimitReached', { max: USER_MAX_GROUPS });
  }
}

export function formatInviteExpiry(
  expiresAtIso: string,
  nowMs: number = Date.now(),
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'groups');
  const expiresMs = Date.parse(expiresAtIso);
  if (!Number.isFinite(expiresMs)) {
    return t('inviteExpiryUnavailable');
  }

  const diffMs = expiresMs - nowMs;
  if (diffMs <= 0) {
    return t('inviteExpired');
  }

  const diffHours = Math.ceil(diffMs / 3_600_000);
  if (diffHours < 1) {
    return t('inviteExpiresUnderOneHour');
  }
  if (diffHours < 24) {
    return t('inviteExpiresHours', { count: diffHours });
  }

  const diffDays = Math.ceil(diffMs / 86_400_000);
  return t('inviteExpiresDays', { count: diffDays });
}

export function formatInviteUses(
  uses: number,
  maxUses: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'groups');
  const safeUses = Math.max(0, Math.trunc(uses));
  const safeMax = Math.max(1, Math.trunc(maxUses));
  return t('inviteUses', { count: safeMax, uses: safeUses });
}

export function formatMemberCount(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const safe = Math.max(0, Math.trunc(count));
  const t = getTranslator(locale, 'onboarding');
  return t('inviteMemberCount', { count: safe });
}

export function formatGroupAlbumCount(count: number, locale: Locale = DEFAULT_LOCALE): string {
  const t = getTranslator(locale, 'groups');
  const safe = Math.max(0, Math.trunc(count));
  if (safe === 0) {
    return t('albumCountZero');
  }
  return t('albumCount', { count: safe });
}

export function formatRatedProgress(
  ratedCount: number,
  memberCount: number,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const t = getTranslator(locale, 'groups');
  const safeRated = Math.max(0, Math.trunc(ratedCount));
  const safeMembers = Math.max(0, Math.trunc(memberCount));
  return t('ratedProgress', { rated: safeRated, members: safeMembers });
}

export function isInviteActive(
  invite: { revokedAt: string | null; expiresAt: string; uses: number; maxUses: number },
  nowMs: number = Date.now(),
): boolean {
  if (invite.revokedAt !== null) {
    return false;
  }
  if (invite.uses >= invite.maxUses) {
    return false;
  }
  const expiresMs = Date.parse(invite.expiresAt);
  return Number.isFinite(expiresMs) && expiresMs > nowMs;
}

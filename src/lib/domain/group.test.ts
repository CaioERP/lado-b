import { describe, expect, it } from 'vitest';
import {
  canChangeMemberRole,
  canDeleteGroup,
  canManageGroup,
  canRemoveGroupAlbum,
  canRemoveMember,
  canTransferOwnership,
  formatGroupAlbumCount,
  formatInviteExpiry,
  formatInviteUses,
  formatMemberCount,
  formatRatedProgress,
  getInviteErrorDescription,
  getInviteStateLabel,
  getRoleLabel,
  isInviteActive,
  parseGroupRole,
  validateGroupAlbumNote,
  validateGroupName,
  validateGroupSettings,
  validateInviteConfig,
} from './group';

describe('group role permission matrix', () => {
  it('parses roles safely and labels them in pt-BR', () => {
    expect(parseGroupRole('owner')).toBe('owner');
    expect(parseGroupRole('admin')).toBe('admin');
    expect(parseGroupRole('member')).toBe('member');
    expect(parseGroupRole('unknown')).toBe('member');
    expect(getRoleLabel('owner')).toBe('Dono');
    expect(getRoleLabel('admin')).toBe('Admin');
    expect(getRoleLabel('member')).toBe('Membro');
  });

  it('grants manage/delete permissions accurately', () => {
    expect(canManageGroup('owner')).toBe(true);
    expect(canManageGroup('admin')).toBe(true);
    expect(canManageGroup('member')).toBe(false);

    expect(canDeleteGroup('owner')).toBe(true);
    expect(canDeleteGroup('admin')).toBe(false);
    expect(canDeleteGroup('member')).toBe(false);
  });

  it('enforces member removal permissions (admin cannot remove owner or admin)', () => {
    expect(canRemoveMember('owner', 'admin', false)).toBe(true);
    expect(canRemoveMember('owner', 'member', false)).toBe(true);
    expect(canRemoveMember('owner', 'owner', true)).toBe(false);

    expect(canRemoveMember('admin', 'member', false)).toBe(true);
    expect(canRemoveMember('admin', 'admin', false)).toBe(false);
    expect(canRemoveMember('admin', 'owner', false)).toBe(false);
    expect(canRemoveMember('admin', 'admin', true)).toBe(false);

    expect(canRemoveMember('member', 'member', false)).toBe(false);
    expect(canRemoveMember('member', 'admin', false)).toBe(false);
  });

  it('restricts role changes and ownership transfer to owner on other non-owner members', () => {
    expect(canChangeMemberRole('owner', 'member', false)).toBe(true);
    expect(canChangeMemberRole('owner', 'admin', false)).toBe(true);
    expect(canChangeMemberRole('owner', 'owner', true)).toBe(false);
    expect(canChangeMemberRole('admin', 'member', false)).toBe(false);
    expect(canChangeMemberRole('member', 'member', false)).toBe(false);

    expect(canTransferOwnership('owner', 'member', false)).toBe(true);
    expect(canTransferOwnership('owner', 'admin', false)).toBe(true);
    expect(canTransferOwnership('owner', 'owner', true)).toBe(false);
    expect(canTransferOwnership('admin', 'member', false)).toBe(false);
  });

  it('allows album removal by adder or group admins/owner', () => {
    expect(canRemoveGroupAlbum('owner', 'other', 'me')).toBe(true);
    expect(canRemoveGroupAlbum('admin', 'other', 'me')).toBe(true);
    expect(canRemoveGroupAlbum('member', 'me', 'me')).toBe(true);
    expect(canRemoveGroupAlbum('member', 'other', 'me')).toBe(false);
    expect(canRemoveGroupAlbum('member', null, 'me')).toBe(false);
  });
});

describe('group validators', () => {
  it('validates group names (1..40 chars)', () => {
    expect(validateGroupName('   ')).toEqual({ ok: false, error: expect.any(String) });
    expect(validateGroupName('a'.repeat(41))).toEqual({ ok: false, error: expect.any(String) });
    expect(validateGroupName('  Domingo   de Disco  ')).toEqual({
      ok: true,
      value: 'Domingo de Disco',
    });
  });

  it('validates group album notes (<= 280 chars)', () => {
    expect(validateGroupAlbumNote('   ')).toEqual({ ok: true, value: null });
    expect(validateGroupAlbumNote('Ouçam no fone')).toEqual({ ok: true, value: 'Ouçam no fone' });
    expect(validateGroupAlbumNote('x'.repeat(281))).toEqual({
      ok: false,
      error: expect.any(String),
    });
  });

  it('validates group settings ranges', () => {
    expect(
      validateGroupSettings({ name: 'Clube', roundDurationDays: 7, pickerTimeoutHours: 48 }),
    ).toEqual({
      ok: true,
      value: { name: 'Clube', roundDurationDays: 7, pickerTimeoutHours: 48 },
    });
    expect(
      validateGroupSettings({ name: 'Clube', roundDurationDays: 0, pickerTimeoutHours: 48 }).ok,
    ).toBe(false);
    expect(
      validateGroupSettings({ name: 'Clube', roundDurationDays: 31, pickerTimeoutHours: 48 }).ok,
    ).toBe(false);
    expect(
      validateGroupSettings({ name: 'Clube', roundDurationDays: 7, pickerTimeoutHours: 11 }).ok,
    ).toBe(false);
    expect(
      validateGroupSettings({ name: 'Clube', roundDurationDays: 7, pickerTimeoutHours: 169 }).ok,
    ).toBe(false);
  });

  it('validates invite configuration options', () => {
    expect(validateInviteConfig({ expiryDays: 7, maxUses: 20 })).toEqual({
      ok: true,
      value: { expiryDays: 7, maxUses: 20 },
    });
    expect(validateInviteConfig({ expiryDays: 14, maxUses: 20 }).ok).toBe(false);
    expect(validateInviteConfig({ expiryDays: 1, maxUses: 0 }).ok).toBe(false);
    expect(validateInviteConfig({ expiryDays: 30, maxUses: 101 }).ok).toBe(false);
  });
});

describe('invite labels and formatting', () => {
  it('returns clear pt-BR labels and descriptions for every invite state', () => {
    expect(getInviteStateLabel(null, true)).toBe('Você já faz parte deste grupo');
    expect(getInviteStateLabel('expired', true)).toBe('Você já faz parte deste grupo');
    expect(getInviteStateLabel(null, false)).toBe('Convite ativo');
    expect(getInviteStateLabel('expired', false)).toBe('Convite expirado');
    expect(getInviteStateLabel('revoked', false)).toBe('Convite revogado');
    expect(getInviteStateLabel('max_uses_reached', false)).toBe('Limite de usos atingido');
    expect(getInviteStateLabel('group_full', false)).toBe('Grupo lotado');
    expect(getInviteErrorDescription('group_full')).toContain('20 membros');
    expect(getInviteErrorDescription('user_group_limit_reached')).toContain('10 grupos');
  });

  it('formats invite expiry relative to current time', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    expect(formatInviteExpiry(new Date(now - 1000).toISOString(), now)).toBe('Expirado');
    expect(formatInviteExpiry(new Date(now + 45 * 60_000).toISOString(), now)).toBe(
      'Expira em 1 hora',
    );
    expect(formatInviteExpiry(new Date(now + 5 * 3_600_000).toISOString(), now)).toBe(
      'Expira em 5 horas',
    );
    expect(formatInviteExpiry(new Date(now + 7 * 86_400_000).toISOString(), now)).toBe(
      'Expira em 7 dias',
    );
  });

  it('formats uses, counts, and active invite checks', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    expect(formatInviteUses(0, 1)).toBe('0 de 1 uso');
    expect(formatInviteUses(3, 20)).toBe('3 de 20 usos');
    expect(formatMemberCount(1)).toBe('1 membro');
    expect(formatMemberCount(6)).toBe('6 membros');
    expect(formatGroupAlbumCount(0)).toBe('Nenhum disco ainda');
    expect(formatGroupAlbumCount(1)).toBe('1 disco');
    expect(formatGroupAlbumCount(8)).toBe('8 discos');
    expect(formatRatedProgress(4, 6)).toBe('4 de 6 avaliaram');

    expect(
      isInviteActive(
        {
          revokedAt: null,
          expiresAt: new Date(now + 10_000).toISOString(),
          uses: 0,
          maxUses: 5,
        },
        now,
      ),
    ).toBe(true);
    expect(
      isInviteActive(
        {
          revokedAt: new Date(now - 1000).toISOString(),
          expiresAt: new Date(now + 10_000).toISOString(),
          uses: 0,
          maxUses: 5,
        },
        now,
      ),
    ).toBe(false);
    expect(
      isInviteActive(
        {
          revokedAt: null,
          expiresAt: new Date(now + 10_000).toISOString(),
          uses: 5,
          maxUses: 5,
        },
        now,
      ),
    ).toBe(false);
  });

  it('formats roles, validators, invite labels, and counts in English', () => {
    const now = Date.UTC(2026, 11, 13, 12, 0, 0);
    expect(getRoleLabel('owner', 'en')).toBe('Owner');
    expect(getRoleLabel('admin', 'en')).toBe('Admin');
    expect(getRoleLabel('member', 'en')).toBe('Member');

    expect(validateGroupName('   ', 'en')).toEqual({
      ok: false,
      error: 'Enter a name for the group.',
    });
    expect(
      validateGroupSettings({ name: 'Club', roundDurationDays: 0, pickerTimeoutHours: 48 }, 'en'),
    ).toEqual({
      ok: false,
      error: 'Round duration must be between 1 and 30 days.',
    });

    expect(formatInviteExpiry(new Date(now - 1000).toISOString(), now, 'en')).toBe('Expired');
    expect(formatInviteExpiry(new Date(now + 5 * 3_600_000).toISOString(), now, 'en')).toBe(
      'Expires in 5 hours',
    );
    expect(formatInviteExpiry(new Date(now + 7 * 86_400_000).toISOString(), now, 'en')).toBe(
      'Expires in 7 days',
    );
    expect(formatInviteUses(0, 1, 'en')).toBe('0 of 1 use');
    expect(formatInviteUses(3, 20, 'en')).toBe('3 of 20 uses');
    expect(formatGroupAlbumCount(0, 'en')).toBe('No albums yet');
    expect(formatGroupAlbumCount(1, 'en')).toBe('1 album');
    expect(formatGroupAlbumCount(8, 'en')).toBe('8 albums');
    expect(formatRatedProgress(4, 6, 'en')).toBe('4 of 6 rated');
  });
});

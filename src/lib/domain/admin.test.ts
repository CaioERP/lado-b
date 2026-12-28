import { describe, expect, it } from 'vitest';
import {
  ADMIN_STORAGE_DEFAULT_LIMIT_BYTES,
  buildAdminPageHref,
  computeAdminPagination,
  computePercent,
  formatAdminDatePtBr,
  formatDecimalPtBr,
  formatDiscoveryKindLabel,
  formatGroupCountPtBr,
  formatLastActivityPtBr,
  formatPercentPtBr,
  formatReviewCountPtBr,
  formatStorageMbPtBr,
  formatWeekStartPtBr,
  parseAdminPageParam,
  parseAdminUsageStats,
} from './admin';

describe('parseAdminPageParam', () => {
  it('defaults to 1 for missing or invalid inputs', () => {
    expect(parseAdminPageParam(undefined)).toBe(1);
    expect(parseAdminPageParam('')).toBe(1);
    expect(parseAdminPageParam('0')).toBe(1);
    expect(parseAdminPageParam('-3')).toBe(1);
    expect(parseAdminPageParam('abc')).toBe(1);
    expect(parseAdminPageParam('1.5')).toBe(1);
    expect(parseAdminPageParam('2e3')).toBe(1);
    expect(parseAdminPageParam(['invalid', '2'])).toBe(1);
  });

  it('parses valid positive integer page numbers', () => {
    expect(parseAdminPageParam('1')).toBe(1);
    expect(parseAdminPageParam(' 4 ')).toBe(4);
    expect(parseAdminPageParam(['3', '9'])).toBe(3);
  });
});

describe('computeAdminPagination', () => {
  it('computes range and navigation flags for multi-page lists', () => {
    expect(computeAdminPagination(1, 37, 20)).toEqual({
      page: 1,
      pageSize: 20,
      totalCount: 37,
      totalPages: 2,
      offset: 0,
      rangeStart: 1,
      rangeEnd: 20,
      hasPrev: false,
      hasNext: true,
    });

    expect(computeAdminPagination(2, 37, 20)).toEqual({
      page: 2,
      pageSize: 20,
      totalCount: 37,
      totalPages: 2,
      offset: 20,
      rangeStart: 21,
      rangeEnd: 37,
      hasPrev: true,
      hasNext: false,
    });
  });

  it('clamps pages beyond the last page down to the last page', () => {
    const clamped = computeAdminPagination(99, 37, 20);
    expect(clamped.page).toBe(2);
    expect(clamped.offset).toBe(20);
    expect(clamped.rangeStart).toBe(21);
    expect(clamped.rangeEnd).toBe(37);
    expect(clamped.hasNext).toBe(false);
  });

  it('handles zero total users safely', () => {
    expect(computeAdminPagination(3, 0, 20)).toEqual({
      page: 1,
      pageSize: 20,
      totalCount: 0,
      totalPages: 1,
      offset: 0,
      rangeStart: 0,
      rangeEnd: 0,
      hasPrev: false,
      hasNext: false,
    });
  });
});

describe('buildAdminPageHref', () => {
  it('omits pagina for page 1 and includes it for subsequent pages', () => {
    expect(buildAdminPageHref(1)).toBe('/admin');
    expect(buildAdminPageHref(0)).toBe('/admin');
    expect(buildAdminPageHref(2)).toBe('/admin?pagina=2');
  });
});

describe('numeric, percent, and storage formatters', () => {
  it('computes bounded percentages safely', () => {
    expect(computePercent(0, 0)).toBe(0);
    expect(computePercent(15, 20)).toBe(75);
    expect(computePercent(1, 3)).toBe(33.3);
    expect(computePercent(50, 20)).toBe(100);
  });

  it('formats decimals, percentages, and storage MB in pt-BR', () => {
    expect(formatDecimalPtBr(null)).toBe('–');
    expect(formatDecimalPtBr(8.2)).toBe('8,2');
    expect(formatPercentPtBr(null)).toBe('–');
    expect(formatPercentPtBr(66.7)).toBe('66,7%');
    expect(formatStorageMbPtBr(ADMIN_STORAGE_DEFAULT_LIMIT_BYTES)).toBe('500,0 MB');
    expect(formatStorageMbPtBr(16_938_675)).toBe('16,2 MB');
  });
});

describe('date and activity formatters', () => {
  const now = new Date('2026-12-14T15:00:00Z');

  it('formats joined dates and week starts in pt-BR', () => {
    expect(formatAdminDatePtBr('2026-12-13T15:00:00Z')).toBe('13/12/2026');
    expect(formatAdminDatePtBr('invalid')).toBe('–');
    expect(formatWeekStartPtBr('2026-12-07')).toBe('07/12');
  });

  it('formats relative and absolute last activity strings in pt-BR', () => {
    expect(formatLastActivityPtBr(null, now)).toBe('sem atividade');
    expect(formatLastActivityPtBr('2026-12-14T14:59:40Z', now)).toBe('última atividade agora');
    expect(formatLastActivityPtBr('2026-12-14T14:40:00Z', now)).toBe('última atividade há 20 min');
    expect(formatLastActivityPtBr('2026-12-14T10:00:00Z', now)).toBe('última atividade há 5 h');
    expect(formatLastActivityPtBr('2026-12-13T12:00:00Z', now)).toBe('última atividade ontem');
    expect(formatLastActivityPtBr('2026-12-10T12:00:00Z', now)).toBe('última atividade há 4 dias');
    expect(formatLastActivityPtBr('2026-11-01T15:00:00Z', now)).toBe(
      'última atividade em 01/11/2026',
    );
  });

  it('formats singular/plural labels and discovery kinds', () => {
    expect(formatReviewCountPtBr(1)).toBe('1 avaliação');
    expect(formatReviewCountPtBr(0)).toBe('0 avaliações');
    expect(formatGroupCountPtBr(1)).toBe('1 grupo');
    expect(formatGroupCountPtBr(4)).toBe('4 grupos');
    expect(formatDiscoveryKindLabel('known')).toBe('Já conhecia');
    expect(formatDiscoveryKindLabel('dislike')).toBe('Não curti');
  });

  it('formats admin metrics, dates, and labels in English when locale is en', () => {
    expect(formatDecimalPtBr(8.2, 1, 'en')).toBe('8.2');
    expect(formatPercentPtBr(66.7, 1, 'en')).toBe('66.7%');
    expect(formatStorageMbPtBr(ADMIN_STORAGE_DEFAULT_LIMIT_BYTES, 'en')).toBe('500.0 MB');
    expect(formatAdminDatePtBr('2026-12-13T15:00:00Z', 'en')).toBe('12/13/2026');
    expect(formatWeekStartPtBr('2026-12-07', 'en')).toBe('12/07');
    expect(formatLastActivityPtBr(null, now, 'en')).toBe('no activity');
    expect(formatLastActivityPtBr('2026-12-14T14:59:40Z', now, 'en')).toBe('last active just now');
    expect(formatLastActivityPtBr('2026-12-14T14:40:00Z', now, 'en')).toBe('last active 20m ago');
    expect(formatLastActivityPtBr('2026-12-14T10:00:00Z', now, 'en')).toBe('last active 5h ago');
    expect(formatLastActivityPtBr('2026-12-13T12:00:00Z', now, 'en')).toBe('last active yesterday');
    expect(formatLastActivityPtBr('2026-12-10T12:00:00Z', now, 'en')).toBe('last active 4d ago');
    expect(formatLastActivityPtBr('2026-11-01T15:00:00Z', now, 'en')).toBe(
      'last active on 11/01/2026',
    );
    expect(formatReviewCountPtBr(1, 'en')).toBe('1 review');
    expect(formatReviewCountPtBr(4, 'en')).toBe('4 reviews');
    expect(formatGroupCountPtBr(1, 'en')).toBe('1 group');
    expect(formatGroupCountPtBr(3, 'en')).toBe('3 groups');
    expect(formatDiscoveryKindLabel('known', 'en')).toBe('Already knew');
    expect(formatDiscoveryKindLabel('dislike', 'en')).toBe('Not for me');
  });
});

describe('parseAdminUsageStats', () => {
  it('returns null for invalid payloads and parses valid jsonb objects', () => {
    expect(parseAdminUsageStats(null)).toBeNull();
    expect(parseAdminUsageStats({})).toBeNull();

    const parsed = parseAdminUsageStats({
      overview: {
        total_users: 6,
        new_users_7d: 2,
        new_users_30d: 6,
        active_users_7d: 4,
        active_users_30d: 5,
      },
      funnel: {
        signed_up: 6,
        with_username: 6,
        in_a_group: 5,
        rated_1_plus: 4,
        rated_5_plus: 3,
      },
      groups: {
        total: 2,
        avg_members: 4.5,
        active_30d: 2,
        with_rounds_enabled: 1,
        invites_created: 3,
        invites_accepted: 2,
      },
      rounds: {
        open_now: 1,
        closed: 4,
        awaiting_pick: 0,
        avg_participation_pct: 87.5,
      },
      reviews: {
        total: 53,
        last_7d: 14,
        avg_per_active_user_30d: 7.8,
        pct_with_text: 90.5,
        track_ratings_total: 12,
        avg_score: 8.2,
      },
      social: {
        follows: 19,
        comments: 8,
        reactions: 10,
        listen_queue_items: 11,
      },
      discovery: {
        known: 3,
        dislike: 1,
      },
      weekly: [{ week_start: '2026-12-07', new_users: 2, reviews: 14 }],
      top_albums: [
        {
          album_id: 'd931288a-3520-4f08-8d0a-6d0ea748ac1e',
          title: 'Clube da Esquina',
          artist: 'Milton Nascimento',
          cover_url: null,
          review_count: 6,
          avg_score: 9.0,
        },
      ],
      top_genres: [{ name: 'MPB', review_count: 14 }],
      storage: {
        db_size_bytes: 16_000_000,
        limit_bytes: ADMIN_STORAGE_DEFAULT_LIMIT_BYTES,
      },
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.overview.totalUsers).toBe(6);
    expect(parsed?.rounds.avgParticipationPct).toBe(87.5);
    expect(parsed?.discovery).toEqual({ known: 3, dislike: 1 });
    expect(parsed?.weekly).toHaveLength(1);
    expect(parsed?.topAlbums[0]?.title).toBe('Clube da Esquina');
    expect(parsed?.topGenres[0]?.name).toBe('MPB');
  });

  it('returns null when any required block is missing and preserves defaults and list filtering', () => {
    const base = {
      overview: { total_users: -3, new_users_7d: '2.9' },
      funnel: {},
      groups: { avg_members: '4.5' },
      rounds: { avg_participation_pct: null },
      reviews: { pct_with_text: '50.5' },
      social: {},
      discovery: { known: '3', bad: 'abc', neg: -2 },
      weekly: [
        { week_start: '2026-12-07', new_users: '2', reviews: -1 },
        { week_start: '   ', new_users: 1, reviews: 1 },
        42,
      ],
      top_albums: [
        { title: 'Transa', artist: 'Caetano Veloso', review_count: 3, avg_score: '9.0' },
        { title: '', artist: 'Missing Title' },
      ],
      top_genres: [{ name: 'MPB', review_count: 4 }, { review_count: 2 }],
      storage: { db_size_bytes: 100, limit_bytes: 0 },
    };

    expect(parseAdminUsageStats({ ...base, storage: undefined })).toBeNull();

    const parsed = parseAdminUsageStats(base);
    expect(parsed).not.toBeNull();
    expect(parsed?.overview).toEqual({
      totalUsers: 0,
      newUsers7d: 2,
      newUsers30d: 0,
      activeUsers7d: 0,
      activeUsers30d: 0,
    });
    expect(parsed?.groups.avgMembers).toBe(4.5);
    expect(parsed?.reviews.pctWithText).toBe(50.5);
    expect(parsed?.discovery).toEqual({ known: 3, bad: 0, neg: 0 });
    expect(parsed?.weekly).toEqual([{ weekStart: '2026-12-07', newUsers: 2, reviews: 0 }]);
    expect(parsed?.topAlbums).toEqual([
      {
        albumId: null,
        title: 'Transa',
        artist: 'Caetano Veloso',
        coverUrl: null,
        reviewCount: 3,
        avgScore: 9,
      },
    ]);
    expect(parsed?.topGenres).toEqual([{ name: 'MPB', reviewCount: 4 }]);
    expect(parsed?.storage).toEqual({ dbSizeBytes: 100, limitBytes: 1 });
  });
});

import { describe, expect, it } from 'vitest';
import {
  bannerColorStyle,
  bannerFileNameFromPath,
  bannerPhotoPublicUrl,
  buildBannerPhotoPath,
  DEFAULT_SECTION_ORDER,
  formatPinnedReviewDate,
  isNowPlayingActive,
  isOwnBannerPhotoPath,
  moveSection,
  planSections,
  profileSectionDomId,
  resolveBanner,
  resolveHiddenSections,
  resolveSectionContent,
  resolveSectionOrder,
  resolveVisibleSections,
  toggleHiddenSection,
  validateAppearanceInput,
  validateBannerPhotoFile,
  type ProfileSectionKey,
} from './profile-appearance';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const UUID_A = '33333333-3333-4333-8333-333333333333';

describe('resolveSectionOrder', () => {
  it('returns the default order when nothing was saved', () => {
    expect(resolveSectionOrder([])).toEqual([...DEFAULT_SECTION_ORDER]);
    expect(resolveSectionOrder(null)).toEqual([...DEFAULT_SECTION_ORDER]);
    expect(resolveSectionOrder(undefined)).toEqual([...DEFAULT_SECTION_ORDER]);
  });

  it('keeps the saved order and appends missing keys in default order', () => {
    expect(resolveSectionOrder(['notas', 'review'])).toEqual([
      'notas',
      'review',
      'top_discos',
      'musicas',
      'numeros',
      'generos',
    ]);
  });

  it('drops unknown keys and duplicates', () => {
    expect(resolveSectionOrder(['musicas', 'wat', 'musicas', 42, 'review', null])).toEqual([
      'musicas',
      'review',
      'top_discos',
      'notas',
      'numeros',
      'generos',
    ]);
  });
});

describe('resolveHiddenSections / resolveVisibleSections', () => {
  it('drops unknown and duplicate hidden keys', () => {
    expect(resolveHiddenSections(['generos', 'x', 'generos'])).toEqual(['generos']);
    expect(resolveHiddenSections(null)).toEqual([]);
  });

  it('removes hidden sections from the ordered list', () => {
    expect(resolveVisibleSections(['notas', 'review'], ['review', 'generos'])).toEqual([
      'notas',
      'top_discos',
      'musicas',
      'numeros',
    ]);
  });

  it('ignores hidden keys that are unknown', () => {
    expect(resolveVisibleSections([], ['nope'])).toEqual([...DEFAULT_SECTION_ORDER]);
  });
});

describe('planSections', () => {
  const allContent: Record<ProfileSectionKey, boolean> = {
    review: true,
    top_discos: true,
    musicas: true,
    notas: true,
    numeros: true,
    generos: true,
  };

  it('follows the saved order and skips hidden sections', () => {
    const planned = planSections({
      order: ['notas', 'top_discos'],
      hidden: ['musicas'],
      hasContent: allContent,
      isOwner: false,
    });
    expect(planned.map((section) => section.key)).toEqual([
      'notas',
      'top_discos',
      'review',
      'numeros',
      'generos',
    ]);
  });

  it('drops sections without content for visitors', () => {
    const planned = planSections({
      order: [],
      hidden: [],
      hasContent: { ...allContent, review: false, generos: false },
      isOwner: false,
    });
    expect(planned.map((section) => section.key)).toEqual([
      'top_discos',
      'musicas',
      'notas',
      'numeros',
    ]);
  });

  it('keeps an empty review hint for the owner only', () => {
    const empty = { ...allContent, review: false, musicas: false };
    const owner = planSections({ order: [], hidden: [], hasContent: empty, isOwner: true });
    expect(owner[0]).toEqual({ key: 'review', hasContent: false });
    expect(owner.map((section) => section.key)).not.toContain('musicas');

    const visitor = planSections({ order: [], hidden: [], hasContent: empty, isOwner: false });
    expect(visitor.map((section) => section.key)).not.toContain('review');
  });

  it('does not show the owner hint for a hidden review', () => {
    const planned = planSections({
      order: [],
      hidden: ['review'],
      hasContent: { ...allContent, review: false },
      isOwner: true,
    });
    expect(planned.map((section) => section.key)).not.toContain('review');
  });
});

describe('resolveSectionContent', () => {
  const base = {
    isOwner: false,
    reviewCount: 12,
    hasPinnedReview: true,
    topAlbumsShown: 4,
    topAlbumsManual: false,
    topTracksCount: 5,
  };

  it('marks everything but Gêneros for a visitor with data', () => {
    expect(resolveSectionContent(base)).toEqual({
      review: true,
      top_discos: true,
      musicas: true,
      notas: true,
      numeros: true,
      generos: false,
    });
  });

  it('shows Gêneros to the owner only, and keeps Músicas for them even when empty', () => {
    expect(resolveSectionContent({ ...base, isOwner: true, topTracksCount: 0 })).toMatchObject({
      generos: true,
      musicas: true,
    });
    expect(resolveSectionContent({ ...base, topTracksCount: 0 }).musicas).toBe(false);
  });

  it('has nothing review-based without reviews', () => {
    expect(
      resolveSectionContent({ ...base, reviewCount: 0, hasPinnedReview: false, isOwner: true }),
    ).toMatchObject({
      review: false,
      top_discos: false,
      notas: false,
      numeros: false,
      generos: false,
    });
  });

  it('keeps Top discos for the owner picking by hand, even with no picks yet', () => {
    const empty = { ...base, topAlbumsShown: 0, topAlbumsManual: true };
    expect(resolveSectionContent(empty).top_discos).toBe(false);
    expect(resolveSectionContent({ ...empty, isOwner: true }).top_discos).toBe(true);
    expect(
      resolveSectionContent({ ...empty, isOwner: true, topAlbumsManual: false }).top_discos,
    ).toBe(false);
  });
});

describe('moveSection / toggleHiddenSection', () => {
  const order = resolveSectionOrder([]);

  it('moves a section up and down by one', () => {
    expect(moveSection(order, 'musicas', 'up').slice(0, 3)).toEqual([
      'review',
      'musicas',
      'top_discos',
    ]);
    expect(moveSection(order, 'review', 'down').slice(0, 2)).toEqual(['top_discos', 'review']);
  });

  it('stays put at the edges and does not mutate the input', () => {
    expect(moveSection(order, 'review', 'up')).toEqual(order);
    expect(moveSection(order, 'generos', 'down')).toEqual(order);
    expect(order).toEqual([...DEFAULT_SECTION_ORDER]);
  });

  it('toggles hidden keys', () => {
    expect(toggleHiddenSection([], 'notas')).toEqual(['notas']);
    expect(toggleHiddenSection(['notas', 'generos'], 'notas')).toEqual(['generos']);
  });
});

describe('profileSectionDomId', () => {
  it('builds a stable anchor id', () => {
    expect(profileSectionDomId('top_discos')).toBe('perfil-top-discos');
    expect(profileSectionDomId('notas')).toBe('perfil-notas');
  });
});

describe('resolveBanner', () => {
  const base = {
    mode: 'cor',
    color: null,
    pattern: null,
    avatarColor: '#7FB8FF',
    seed: 'Nina',
    albumCoverUrl: null,
    photoUrl: null,
  } as const;

  it('uses the avatar color with grooves for someone who never chose', () => {
    expect(resolveBanner({ ...base, mode: null })).toEqual({
      kind: 'cor',
      color: '#7FB8FF',
      pattern: 'sulcos',
    });
  });

  it('uses the chosen color and pattern in color mode', () => {
    expect(resolveBanner({ ...base, color: '#f4a6c6', pattern: 'liso' })).toEqual({
      kind: 'cor',
      color: '#F4A6C6',
      pattern: 'liso',
    });
  });

  it('falls back to a palette color when the chosen one is not in the palette', () => {
    const resolved = resolveBanner({ ...base, color: '#123456' });
    expect(resolved.kind).toBe('cor');
  });

  it('renders the album cover in cover mode, keeping a color fallback', () => {
    expect(resolveBanner({ ...base, mode: 'capa', albumCoverUrl: ' https://cdn/x.jpg ' })).toEqual({
      kind: 'capa',
      coverUrl: 'https://cdn/x.jpg',
      fallback: { color: '#7FB8FF', pattern: 'sulcos' },
    });
  });

  it('falls back to color when the cover album has no cover or is not readable', () => {
    expect(resolveBanner({ ...base, mode: 'capa', albumCoverUrl: null }).kind).toBe('cor');
    expect(resolveBanner({ ...base, mode: 'capa', albumCoverUrl: '   ' }).kind).toBe('cor');
  });

  it('renders the photo in photo mode and falls back to color without one', () => {
    expect(resolveBanner({ ...base, mode: 'foto', photoUrl: 'https://s/p.webp' })).toEqual({
      kind: 'foto',
      url: 'https://s/p.webp',
      fallback: { color: '#7FB8FF', pattern: 'sulcos' },
    });
    expect(resolveBanner({ ...base, mode: 'foto', photoUrl: null }).kind).toBe('cor');
  });

  it('treats an unknown mode as color', () => {
    expect(
      resolveBanner({ ...base, mode: 'gif', albumCoverUrl: 'https://c', photoUrl: 'https://p' })
        .kind,
    ).toBe('cor');
  });

  it('keeps the default pattern on unknown patterns', () => {
    expect(resolveBanner({ ...base, pattern: 'listras' })).toMatchObject({ pattern: 'sulcos' });
  });
});

describe('bannerColorStyle', () => {
  it('is flat for liso and adds radial grooves for sulcos', () => {
    expect(bannerColorStyle('#B9A6FF', 'liso')).toEqual({ backgroundColor: '#B9A6FF' });
    const grooved = bannerColorStyle('#B9A6FF', 'sulcos');
    expect(grooved.backgroundColor).toBe('#B9A6FF');
    expect(grooved.backgroundImage).toContain('repeating-radial-gradient');
  });
});

describe('banner photo rules', () => {
  it('accepts jpg, png and webp up to 2 MB', () => {
    expect(validateBannerPhotoFile({ type: 'image/jpeg', size: 1000 })).toEqual({
      ok: true,
      extension: 'jpg',
    });
    expect(validateBannerPhotoFile({ type: 'image/png', size: 2 * 1024 * 1024 })).toEqual({
      ok: true,
      extension: 'png',
    });
    expect(validateBannerPhotoFile({ type: 'IMAGE/WEBP', size: 10 })).toEqual({
      ok: true,
      extension: 'webp',
    });
  });

  it('rejects other types, empty files and files over 2 MB', () => {
    expect(validateBannerPhotoFile({ type: 'image/gif', size: 10 })).toEqual({
      ok: false,
      error: 'type',
    });
    expect(validateBannerPhotoFile({ type: '', size: 10 })).toEqual({ ok: false, error: 'type' });
    expect(validateBannerPhotoFile({ type: 'image/png', size: 0 })).toEqual({
      ok: false,
      error: 'empty',
    });
    expect(validateBannerPhotoFile({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toEqual({
      ok: false,
      error: 'size',
    });
  });

  it('builds and recognises paths inside the user own folder only', () => {
    const path = buildBannerPhotoPath(USER_ID, 'webp', 1_767_225_600_000);
    expect(path).toBe(`${USER_ID}/banner-1767225600000.webp`);
    expect(isOwnBannerPhotoPath(path, USER_ID)).toBe(true);
    expect(bannerFileNameFromPath(path)).toBe('banner-1767225600000.webp');

    expect(isOwnBannerPhotoPath(path, OTHER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(`${USER_ID}/../${OTHER_ID}/banner-1.webp`, USER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(`${USER_ID}/sub/banner-1.webp`, USER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(`${USER_ID}/avatar.webp`, USER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(`${USER_ID}/banner-1.gif`, USER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(null, USER_ID)).toBe(false);
    expect(isOwnBannerPhotoPath(42, USER_ID)).toBe(false);
  });

  it('builds the public storage URL', () => {
    expect(bannerPhotoPublicUrl('https://x.supabase.co/', `${USER_ID}/banner-1.webp`)).toBe(
      `https://x.supabase.co/storage/v1/object/public/avatars/${USER_ID}/banner-1.webp`,
    );
  });
});

describe('isNowPlayingActive', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');

  it('is active for up to 7 days after it was set', () => {
    expect(isNowPlayingActive('2026-12-20T11:00:00.000Z', now)).toBe(true);
    expect(isNowPlayingActive('2026-12-13T12:00:00.000Z', now)).toBe(true);
  });

  it('expires after 7 days and ignores missing or invalid dates', () => {
    expect(isNowPlayingActive('2026-12-13T11:59:59.000Z', now)).toBe(false);
    expect(isNowPlayingActive(null, now)).toBe(false);
    expect(isNowPlayingActive('not a date', now)).toBe(false);
  });

  it('ignores dates in the future', () => {
    expect(isNowPlayingActive('2026-12-21T12:00:00.000Z', now)).toBe(false);
  });
});

describe('formatPinnedReviewDate', () => {
  const now = new Date('2026-12-20T12:00:00.000Z');

  it('writes day and month in the viewer language, without the year in the current one', () => {
    expect(formatPinnedReviewDate('2026-11-03T15:00:00.000Z', 'pt-BR', now)).toBe('3 de novembro');
    expect(formatPinnedReviewDate('2026-11-03T15:00:00.000Z', 'en', now)).toBe('November 3');
  });

  it('adds the year for other years and uses the São Paulo day', () => {
    expect(formatPinnedReviewDate('2025-03-10T15:00:00.000Z', 'pt-BR', now)).toBe(
      '10 de março de 2025',
    );
    // 01:30 UTC on the 4th is still the 3rd in São Paulo.
    expect(formatPinnedReviewDate('2026-11-04T01:30:00.000Z', 'pt-BR', now)).toBe('3 de novembro');
  });

  it('returns an empty string for invalid dates', () => {
    expect(formatPinnedReviewDate('nope', 'pt-BR', now)).toBe('');
  });
});

describe('validateAppearanceInput', () => {
  const valid = {
    bannerMode: 'cor',
    bannerColor: '#b9a6ff',
    bannerPattern: 'liso',
    bannerAlbumId: null,
    bannerPhotoPath: null,
    pinnedReviewId: UUID_A,
    nowPlayingAlbumId: null,
    sectionOrder: ['notas', 'review'],
    hiddenSections: ['generos'],
  };

  it('accepts a valid payload, normalising color and completing the order', () => {
    const result = validateAppearanceInput(valid, USER_ID);
    expect(result).toEqual({
      ok: true,
      value: {
        bannerMode: 'cor',
        bannerColor: '#B9A6FF',
        bannerPattern: 'liso',
        bannerAlbumId: null,
        bannerPhotoPath: null,
        pinnedReviewId: UUID_A,
        nowPlayingAlbumId: null,
        sectionOrder: ['notas', 'review', 'top_discos', 'musicas', 'numeros', 'generos'],
        hiddenSections: ['generos'],
      },
    });
  });

  it('treats a null color as "use the avatar color"', () => {
    expect(validateAppearanceInput({ ...valid, bannerColor: null }, USER_ID)).toMatchObject({
      ok: true,
      value: { bannerColor: null },
    });
  });

  it.each([
    ['not an object', 'nope', 'input'],
    ['an array', [], 'input'],
    ['unknown mode', { ...valid, bannerMode: 'video' }, 'banner_mode'],
    ['unknown pattern', { ...valid, bannerPattern: 'xadrez' }, 'banner_pattern'],
    ['color outside the palette', { ...valid, bannerColor: '#000000' }, 'banner_color'],
    ['non-string color', { ...valid, bannerColor: 7 }, 'banner_color'],
    ['bad album id', { ...valid, bannerAlbumId: 'abc' }, 'banner_album_id'],
    ['cover mode without an album', { ...valid, bannerMode: 'capa' }, 'banner_album_id'],
    ['bad review id', { ...valid, pinnedReviewId: 'abc' }, 'pinned_review_id'],
    ['bad now playing id', { ...valid, nowPlayingAlbumId: 5 }, 'now_playing_album_id'],
    ['unknown section key', { ...valid, sectionOrder: ['review', 'x'] }, 'section_order'],
    ['duplicate section key', { ...valid, sectionOrder: ['review', 'review'] }, 'section_order'],
    ['order not an array', { ...valid, sectionOrder: 'review' }, 'section_order'],
    ['unknown hidden key', { ...valid, hiddenSections: ['x'] }, 'hidden_sections'],
    [
      'too many hidden keys',
      { ...valid, hiddenSections: new Array(7).fill('notas') },
      'hidden_sections',
    ],
  ])('rejects %s', (_label, payload, field) => {
    expect(validateAppearanceInput(payload, USER_ID)).toEqual({ ok: false, field });
  });

  it('only accepts a banner photo inside the user own folder', () => {
    const own = `${USER_ID}/banner-123.webp`;
    expect(
      validateAppearanceInput({ ...valid, bannerMode: 'foto', bannerPhotoPath: own }, USER_ID),
    ).toMatchObject({ ok: true, value: { bannerPhotoPath: own } });

    expect(
      validateAppearanceInput(
        { ...valid, bannerMode: 'foto', bannerPhotoPath: `${OTHER_ID}/banner-123.webp` },
        USER_ID,
      ),
    ).toEqual({ ok: false, field: 'banner_photo_path' });
    expect(
      validateAppearanceInput({ ...valid, bannerMode: 'foto', bannerPhotoPath: null }, USER_ID),
    ).toEqual({ ok: false, field: 'banner_photo_path' });
  });

  it('keeps a stored photo path while another mode is selected', () => {
    const own = `${USER_ID}/banner-123.png`;
    expect(
      validateAppearanceInput({ ...valid, bannerMode: 'cor', bannerPhotoPath: own }, USER_ID),
    ).toMatchObject({ ok: true, value: { bannerMode: 'cor', bannerPhotoPath: own } });
  });
});

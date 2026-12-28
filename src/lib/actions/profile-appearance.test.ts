import { beforeEach, describe, expect, it, vi } from 'vitest';

const revalidatePath = vi.fn();
const createClient = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args) }));
vi.mock('@/lib/i18n/server', () => ({ getLocale: async () => 'pt-BR' }));
vi.mock('@/lib/supabase/server', () => ({ createClient: () => createClient() }));

import { saveProfileAppearanceAction, setPinnedReviewAction } from './profile-appearance';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const REVIEW_ID = '33333333-3333-4333-8333-333333333333';
const ALBUM_ID = '44444444-4444-4444-8444-444444444444';

interface QueryState {
  table: string;
  op: 'select' | 'update';
  filters: Record<string, unknown>;
  payload?: Record<string, unknown>;
}

interface FakeOptions {
  user?: { id: string } | null;
  /** Result for a query; default is "not found". */
  handle?: (state: QueryState) => { data: unknown; error: unknown };
  storageList?: Array<{ name: string; metadata?: Record<string, unknown> }>;
}

function makeSupabase(options: FakeOptions = {}) {
  const user = options.user === undefined ? { id: USER_ID } : options.user;
  const queries: QueryState[] = [];
  const removed: string[][] = [];
  const handle = options.handle ?? (() => ({ data: null, error: null }));

  const from = (table: string) => {
    const state: QueryState = { table, op: 'select', filters: {} };
    const run = () => {
      queries.push({ ...state, filters: { ...state.filters } });
      return Promise.resolve(handle(state));
    };
    const query = {
      select: () => query,
      update: (payload: Record<string, unknown>) => {
        state.op = 'update';
        state.payload = payload;
        return query;
      },
      eq: (key: string, value: unknown) => {
        state.filters[key] = value;
        return query;
      },
      maybeSingle: () => run(),
      then: (onFulfilled: (value: unknown) => unknown) => run().then(onFulfilled),
    };
    return query;
  };

  const supabase = {
    auth: {
      getUser: async () => ({ data: { user }, error: user ? null : new Error('no session') }),
    },
    from,
    storage: {
      from: () => ({
        list: async () => ({ data: options.storageList ?? [], error: null }),
        remove: async (paths: string[]) => {
          removed.push(paths);
          return { data: [], error: null };
        },
      }),
    },
  };

  createClient.mockResolvedValue(supabase);
  return { queries, removed };
}

const validInput = {
  bannerMode: 'cor',
  bannerColor: '#7FB8FF',
  bannerPattern: 'sulcos',
  bannerAlbumId: null,
  bannerPhotoPath: null,
  pinnedReviewId: null,
  nowPlayingAlbumId: null,
  sectionOrder: ['notas', 'review', 'top_discos', 'musicas', 'numeros', 'generos'],
  hiddenSections: ['generos'],
};

/** Own profile row + pass-through for everything else. */
function profileHandle(
  extra?: (state: QueryState) => { data: unknown; error: unknown } | undefined,
) {
  return (state: QueryState) => {
    const custom = extra?.(state);
    if (custom) {
      return custom;
    }
    if (state.table === 'profiles' && state.op === 'select') {
      return {
        data: {
          username: 'nina',
          banner_photo_path: null,
          now_playing_album_id: null,
          now_playing_set_at: null,
        },
        error: null,
      };
    }
    if (state.table === 'profiles' && state.op === 'update') {
      return { data: { username: 'nina', pinned_review_id: null }, error: null };
    }
    return { data: null, error: null };
  };
}

beforeEach(() => {
  revalidatePath.mockReset();
  createClient.mockReset();
});

describe('saveProfileAppearanceAction', () => {
  it('rejects a signed-out caller without touching the database', async () => {
    const { queries } = makeSupabase({ user: null });
    const result = await saveProfileAppearanceAction(validInput);
    expect(result.ok).toBe(false);
    expect(queries).toHaveLength(0);
  });

  it.each([
    ['unknown mode', { ...validInput, bannerMode: 'video' }],
    ['color outside the palette', { ...validInput, bannerColor: '#000000' }],
    ['unknown section key', { ...validInput, sectionOrder: ['review', 'hack'] }],
    ['bad review id', { ...validInput, pinnedReviewId: 'not-a-uuid' }],
    [
      'photo in someone else folder',
      { ...validInput, bannerMode: 'foto', bannerPhotoPath: `${OTHER_ID}/banner-1.webp` },
    ],
    ['a string instead of an object', 'oops'],
  ])('rejects %s before any query', async (_label, payload) => {
    const { queries } = makeSupabase();
    const result = await saveProfileAppearanceAction(payload);
    expect(result.ok).toBe(false);
    expect(queries).toHaveLength(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it('refuses to pin a review that is not the caller own', async () => {
    const { queries } = makeSupabase({ handle: profileHandle() });
    const result = await saveProfileAppearanceAction({ ...validInput, pinnedReviewId: REVIEW_ID });
    expect(result).toMatchObject({ ok: false, field: 'pinned_review_id' });
    const review = queries.find((q) => q.table === 'reviews');
    expect(review?.filters).toMatchObject({ id: REVIEW_ID, user_id: USER_ID });
    expect(queries.some((q) => q.op === 'update')).toBe(false);
  });

  it('refuses a cover banner for an album the caller never reviewed', async () => {
    const { queries } = makeSupabase({ handle: profileHandle() });
    const result = await saveProfileAppearanceAction({
      ...validInput,
      bannerMode: 'capa',
      bannerAlbumId: ALBUM_ID,
    });
    expect(result).toMatchObject({ ok: false, field: 'banner_album_id' });
    expect(queries.some((q) => q.op === 'update')).toBe(false);
  });

  it('refuses an uploaded photo that is missing, too big or the wrong type (deleting bad ones)', async () => {
    const path = `${USER_ID}/banner-100.webp`;
    const photoInput = { ...validInput, bannerMode: 'foto', bannerPhotoPath: path };

    const missing = makeSupabase({ handle: profileHandle(), storageList: [] });
    expect(await saveProfileAppearanceAction(photoInput)).toMatchObject({
      ok: false,
      field: 'banner_photo_path',
    });
    expect(missing.queries.some((q) => q.op === 'update')).toBe(false);

    const big = makeSupabase({
      handle: profileHandle(),
      storageList: [
        { name: 'banner-100.webp', metadata: { size: 3 * 1024 * 1024, mimetype: 'image/webp' } },
      ],
    });
    expect(await saveProfileAppearanceAction(photoInput)).toMatchObject({
      ok: false,
      field: 'banner_photo_path',
    });
    expect(big.removed).toEqual([[path]]);
    expect(big.queries.some((q) => q.op === 'update')).toBe(false);

    const wrongType = makeSupabase({
      handle: profileHandle(),
      storageList: [{ name: 'banner-100.webp', metadata: { size: 100, mimetype: 'image/gif' } }],
    });
    expect(await saveProfileAppearanceAction(photoInput)).toMatchObject({ ok: false });
    expect(wrongType.removed).toEqual([[path]]);
  });

  it('saves a valid payload, revalidates the profile and deletes the old banner files', async () => {
    const newPath = `${USER_ID}/banner-200.webp`;
    const { queries, removed } = makeSupabase({
      handle: profileHandle((state) =>
        state.table === 'reviews' ? { data: { id: REVIEW_ID }, error: null } : undefined,
      ),
      storageList: [
        { name: 'banner-100.png', metadata: { size: 10, mimetype: 'image/png' } },
        { name: 'banner-200.webp', metadata: { size: 2000, mimetype: 'image/webp' } },
        { name: 'avatar-keep.webp' },
      ],
    });

    const result = await saveProfileAppearanceAction({
      ...validInput,
      bannerMode: 'foto',
      bannerPhotoPath: newPath,
      pinnedReviewId: REVIEW_ID,
    });

    expect(result).toEqual({ ok: true, username: 'nina' });

    const update = queries.find((q) => q.table === 'profiles' && q.op === 'update');
    expect(update?.filters).toEqual({ id: USER_ID });
    expect(update?.payload).toMatchObject({
      banner_mode: 'foto',
      banner_color: '#7FB8FF',
      banner_pattern: 'sulcos',
      banner_photo_path: newPath,
      pinned_review_id: REVIEW_ID,
      now_playing_album_id: null,
      now_playing_set_at: null,
      hidden_sections: ['generos'],
    });
    expect(update?.payload?.section_order).toEqual(validInput.sectionOrder);

    // Only the stale banner is deleted; the one in use and non-banner files stay.
    expect(removed).toEqual([[`${USER_ID}/banner-100.png`]]);
    expect(revalidatePath).toHaveBeenCalledWith('/u/nina');
  });

  it('starts the 7 days of "Ouvindo agora" only when the pick changes', async () => {
    const changed = makeSupabase({
      handle: profileHandle((state) =>
        state.table === 'albums' ? { data: { id: ALBUM_ID }, error: null } : undefined,
      ),
    });
    await saveProfileAppearanceAction({ ...validInput, nowPlayingAlbumId: ALBUM_ID });
    const setAt = changed.queries.find((q) => q.op === 'update')?.payload?.now_playing_set_at;
    expect(typeof setAt).toBe('string');
    expect(Number.isNaN(Date.parse(setAt as string))).toBe(false);

    const unchanged = makeSupabase({
      handle: profileHandle((state) =>
        state.table === 'profiles' && state.op === 'select'
          ? {
              data: {
                username: 'nina',
                banner_photo_path: null,
                now_playing_album_id: ALBUM_ID,
                now_playing_set_at: '2026-12-18T10:00:00.000Z',
              },
              error: null,
            }
          : undefined,
      ),
    });
    await saveProfileAppearanceAction({ ...validInput, nowPlayingAlbumId: ALBUM_ID });
    const unchangedUpdate = unchanged.queries.find((q) => q.op === 'update');
    expect(unchangedUpdate?.payload).not.toHaveProperty('now_playing_set_at');
  });

  it('maps the database trigger errors to friendly messages', async () => {
    makeSupabase({
      handle: profileHandle((state) => {
        if (state.table === 'reviews') {
          return { data: { id: REVIEW_ID }, error: null };
        }
        if (state.table === 'profiles' && state.op === 'update') {
          return {
            data: null,
            error: { code: '23514', message: 'violates profiles_pinned_review_owner_check' },
          };
        }
        return undefined;
      }),
    });
    const result = await saveProfileAppearanceAction({ ...validInput, pinnedReviewId: REVIEW_ID });
    expect(result).toMatchObject({ ok: false, field: 'pinned_review_id' });
  });
});

describe('setPinnedReviewAction', () => {
  it('rejects a malformed id and a signed-out caller', async () => {
    const signedIn = makeSupabase();
    expect((await setPinnedReviewAction('nope')).ok).toBe(false);
    expect(signedIn.queries).toHaveLength(0);

    makeSupabase({ user: null });
    expect((await setPinnedReviewAction(REVIEW_ID)).ok).toBe(false);
  });

  it('refuses a review that is not the caller own', async () => {
    const { queries } = makeSupabase({ handle: profileHandle() });
    const result = await setPinnedReviewAction(REVIEW_ID);
    expect(result.ok).toBe(false);
    expect(queries.some((q) => q.op === 'update')).toBe(false);
  });

  it('pins an own review and unpins with null, revalidating the profile', async () => {
    const pin = makeSupabase({
      handle: profileHandle((state) => {
        if (state.table === 'reviews') {
          return { data: { id: REVIEW_ID }, error: null };
        }
        if (state.table === 'profiles' && state.op === 'update') {
          return {
            data: { username: 'nina', pinned_review_id: state.payload?.pinned_review_id },
            error: null,
          };
        }
        return undefined;
      }),
    });
    expect(await setPinnedReviewAction(REVIEW_ID)).toEqual({ ok: true, pinnedReviewId: REVIEW_ID });
    expect(pin.queries.find((q) => q.op === 'update')?.payload).toEqual({
      pinned_review_id: REVIEW_ID,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/u/nina');

    const unpin = makeSupabase({
      handle: profileHandle((state) =>
        state.table === 'profiles' && state.op === 'update'
          ? { data: { username: 'nina', pinned_review_id: null }, error: null }
          : undefined,
      ),
    });
    expect(await setPinnedReviewAction(null)).toEqual({ ok: true, pinnedReviewId: null });
    expect(unpin.queries.some((q) => q.table === 'reviews')).toBe(false);
  });
});

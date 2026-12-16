# M8g Músicas e Tops — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Song search that lands on the album page with the song ready to rate, song ratings in the home feed, a Top 5 songs section on profiles (auto or hand-picked), and a Last.fm-style album grid with 4/8/10 albums.

**Architecture:** Extend the existing pieces instead of adding pages: `/buscar` gets a `musicas` tab backed by Deezer `/search/track`; `/album/deezer/[deezerId]` forwards a `faixa` hint that the album page resolves to an internal track id; the `home_feed` RPC gains a `kind` column with per-(author, album, day) track groups; profiles get `top_albums_size`, `top_tracks_mode` and a `profile_top_tracks` table, guarded by a new `track_rating_visible_to()` function.

**Tech Stack:** Next.js 16.5 (read `node_modules/next/dist/docs/` before touching routes), React 19, Supabase Postgres + RLS, Tailwind, vitest (unit + db projects), Playwright, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-15-musicas-e-tops-design.md` (Portuguese). Read it first; this plan argues from it.

## Global Constraints

- All user-facing copy goes through the typed i18n catalogs in `src/lib/i18n/messages/{pt-BR,en}/<namespace>.ts`, both languages, keeping `src/lib/i18n/i18n.test.ts` (key + placeholder parity) green. Client components use `useTranslations(ns)` and their page must provide `ns` via `<TranslationsProvider namespaces={[...]}>` (`src/lib/i18n/provider.tsx`); server code uses `getTranslations(ns)` / `getTranslator(locale, ns)`.
- Scores: 0–10 in 0.5 steps, printed with `formatScore` (dot decimal in both languages).
- Blind rule: nothing from an album in an open round may reach a reader who cannot see it — home feed, auto Top 5, manual Top 5, and visitors (anon) included.
- Migrations: new files in `supabase/migrations/` named `20261228000000_...` onward (check `ls supabase/migrations` and pick the next free version; other sessions also add migrations). Never edit applied migrations. Update `src/lib/supabase/database.types.ts` by hand to match.
- Top albums size ∈ {4, 8, 10}, default 4. Top songs size is fixed at 5. Top songs mode ∈ {'auto','manual'}, default 'auto'.
- Song search only in the normal `/buscar` context; when `/buscar` runs in round-pick or group-add context (existing `rodada`/`grupo` params), no `Músicas` tab.
- No new Deezer calls beyond the user's own song search request.
- Formatting: Prettier (`pnpm exec prettier --write`), `pnpm lint` clean, `pnpm exec tsc --noEmit` clean.

## Review Focus

- A visitor or a non-member probing `/u/<user>` while that user has rated songs on an album in an open round sees no trace of those songs (auto and manual Top 5, feed) → pinned by the db tests in Task 1 and the e2e in Task 6.
- Paging the home feed ("Carregar mais") with reviews and track groups interleaved at equal timestamps never repeats or skips an item → pinned by the db test in Task 5.
- A song search result whose album is already in the catalog without `tracks.deezer_id` still highlights the right song when titles differ only by accents/case/"(Remastered)" → pinned by the unit tests in Task 2.
- A user with a manual Top of 8 who switches to 4 and back to 8 gets the same 8 albums back → pinned by the e2e in Task 3.
- Rating 12 songs of one album the same day yields exactly one feed line → pinned by the db test in Task 5.

---

### Task 1: Schema, visibility function and RLS

**Files:**
- Create: `supabase/migrations/<next>_m8g_songs_and_tops.sql`
- Modify: `src/lib/supabase/database.types.ts`
- Test: `tests/db/m8g-songs-and-tops.test.ts` (follow the style of the existing `tests/db/*` RLS tests: transaction with rollback, `set local role`, `request.jwt.claims`)

**Interfaces:**
- Produces (SQL):
  - `tracks.deezer_id bigint null` + partial unique index on `(album_id, deezer_id) where deezer_id is not null`.
  - `profiles.top_albums_size smallint not null default 4 check (top_albums_size in (4, 8, 10))`.
  - `profile_top_albums` position check widened to `between 1 and 10` (drop + re-add `profile_top_albums_position_check`).
  - `profiles.top_tracks_mode text not null default 'auto' check (top_tracks_mode in ('auto','manual'))`.
  - `public.profile_top_tracks (user_id uuid references profiles on delete cascade, position smallint check (position between 1 and 5), track_id uuid, album_id uuid, created_at timestamptz default now(), primary key (user_id, position), unique (user_id, track_id), foreign key (track_id, album_id) references tracks (id, album_id) on delete cascade)`.
  - `public.track_rating_visible_to(author_id uuid, album_id uuid, reader_id uuid) returns boolean` — `security definer`, `stable`, `set search_path = ''`. Same reader_id/auth.uid() anti-probing guard as `review_visible_to()`. Authenticated reader: delegate to `review_visible_to(author_id, album_id, reader_id)`. Anon reader: true only if the author's profile is public with a username, a `track_ratings` row exists for (author, album), and the album is not in a currently open round of any group the author belongs to. Grant execute to anon, authenticated.
  - `track_ratings` select policy replaced to use `track_rating_visible_to(user_id, album_id, (select auth.uid()))`, applying to `anon, authenticated`; `grant select on track_ratings to anon`.
  - `profile_top_tracks` RLS: select for anon+authenticated using `track_rating_visible_to(user_id, album_id, (select auth.uid()))`; insert/update/delete only `auth.uid() = user_id`, and insert/update `with check` requiring a `track_ratings` row for (user_id, track_id).

- [ ] **Step 1: Write failing db tests** in `tests/db/m8g-songs-and-tops.test.ts`:
  - `anon sees a public author's track rating on an album with no album review`
  - `anon does not see a track rating on an album in an open round of the author's group`
  - `anon does not see track ratings of a private profile`
  - `group member who has not rated the open-round album does not see a fellow member's track rating on it` and `does see it after rating the album`
  - `profile_top_tracks row on an open-round album is hidden from a non-rated member and from anon`
  - `cannot pin a track the user has not rated` (insert fails)
  - `top_albums_size rejects 5` and `profile_top_albums accepts position 10, rejects 11`
- [ ] **Step 2:** Run `pnpm exec vitest run --project db tests/db/m8g-songs-and-tops.test.ts` → FAIL (relation/function missing). (Needs `.env.local` with `SUPABASE_DB_URL` and the migration applied to dev via `node scripts/db/push.mjs`; if the environment is missing, write the tests and report that they were not run.)
- [ ] **Step 3:** Write the migration and update `database.types.ts`.
- [ ] **Step 4:** Apply to dev (`node scripts/db/push.mjs`) and rerun → PASS.
- [ ] **Step 5:** Commit `feat(db): M8g songs and tops schema + track_rating_visible_to`.

### Task 2: Song search and landing on the album

**Files:**
- Modify: `src/lib/catalog/deezer-mapper.mjs` (keep each track's Deezer id), `src/lib/catalog/deezer-types.ts`, `src/lib/catalog/deezer.ts`, `src/lib/catalog/import-album.ts` (upsert `deezer_id`), `src/app/(app)/buscar/page.tsx`, `src/app/(app)/album/deezer/[deezerId]/page.tsx`, `src/app/(app)/album/[id]/page.tsx` (read `faixa`, pass to tracklist), search/album catalogs.
- Create: `src/lib/domain/track-match.ts` + `src/lib/domain/track-match.test.ts`
- Test: `src/lib/catalog/deezer-mapper.test.ts`

**Interfaces:**
- Produces:
  - `DeezerTrackItem` gains `deezerId: number | null`.
  - `interface DeezerTrackSearchItem { deezerTrackId: number; title: string; durationS: number | null; artist: string; albumDeezerId: number; albumTitle: string; coverUrl: string | null }`
  - `searchDeezerTracks(rawQuery: string, limit = 15): Promise<DeezerResult<DeezerTrackSearchItem[]>>` (uses `/search/track`, same caching as `searchDeezerAlbums`).
  - `normalizeTrackTitleForMatch(title: string): string` — lowercase, strip accents (NFD), strip the same version suffixes the tracklist already strips for display (reuse that helper from `src/lib/domain/review.ts`/`album.ts`), collapse whitespace.
  - `matchTrackForHint(tracks: Array<{ id: string; deezerId: number | null; title: string; durationS: number | null }>, hint: { deezerTrackId: number | null; title: string | null; durationS: number | null }): string | null` — deezer id match first; else normalized-title matches, tie broken by smallest |duration diff|; null if none.
  - Song result link: `/album/deezer/<albumDeezerId>?faixa=<deezerTrackId>&t=<encodeURIComponent(title)>&d=<durationS>`.
  - `/album/deezer/[deezerId]` forwards to `/album/<albumId>?faixa=<deezerTrackId>&t=..&d=..` (only these params, validated: positive int / ≤200 chars / 0–7200).
  - Album page: resolves the hint with `matchTrackForHint` over the album's tracks; when a title match is used and the track has no `deezer_id`, it stores it (server-side, admin client, one `update`). Passes `highlightTrackId: string | null` to `TracklistSection` (behaviour in Task 7).

- [ ] **Step 1: Failing unit tests** — `track-match.test.ts`: `prefers deezer id`, `matches "Tudo Que Você Podia Ser" to "Tudo que voce podia ser (Remastered)"`, `breaks title ties by closest duration`, `returns null when nothing matches`; `deezer-mapper.test.ts`: `keeps track deezerId`, plus a mapper test for the `/search/track` payload (skips rows without id/album).
- [ ] **Step 2:** `pnpm exec vitest run --project unit src/lib/domain/track-match.test.ts src/lib/catalog/deezer-mapper.test.ts` → FAIL.
- [ ] **Step 3:** Implement the interfaces above; add the `musicas` tab to `/buscar` (tab order Álbuns · Músicas · Pessoas, `?tipo=musicas`; result rows: cover, song title, artist · album, duration), hidden in round-pick / group-add contexts.
- [ ] **Step 4:** Unit tests PASS; tsc + lint clean.
- [ ] **Step 5:** Commit `feat(search): song search tab and album landing hint`.

### Task 3: Top albums grid with 4/8/10

**Files:**
- Modify: `src/lib/domain/review.ts` (`TOP_ALBUMS_MAX` → 10), `src/lib/domain/top-albums.ts` (`TOP_ALBUMS_LIMIT` → 10 + `TOP_ALBUMS_SIZES = [4, 8, 10] as const`, `type TopAlbumsSize`, `resolveTopAlbumsSize(raw: unknown): TopAlbumsSize`), `src/lib/data/profiles.ts` (select `top_albums_size`; auto top uses the size as limit), `src/lib/actions/top-albums.ts` (positions 1..size instead of 1..4; new `setTopAlbumsSizeAction(size: number): Promise<TopAlbumActionResult>`), `src/app/(app)/u/[username]/page.tsx`, `src/app/(app)/u/[username]/top-albums-section.tsx`, `profile` catalogs, `src/lib/account/export.ts`.
- Test: `src/lib/domain/top-albums.test.ts`, `tests/e2e/m8g-top-albums.spec.ts`

**Interfaces:**
- Produces: `TopAlbumsSection` props gain `size: TopAlbumsSize`; manual mode shows only positions ≤ size (rows above size are kept in the table).
- Grid: cover tiles with album title, artist and score over a bottom dark gradient (`docs/DESIGN.md` tokens). Desktop columns: 4 → 4, 8 → 4, 10 → 5; mobile 2 columns. Owner-only segmented control "4 · 8 · 10" next to "Editar". Heading "Top {size}".

- [ ] **Step 1: Failing tests** — unit: `resolveTopAlbumsSize` (4/8/10 pass through, anything else → 4); e2e `m8g-top-albums.spec.ts`: Nina switches to 8 → grid shows up to 8 tiles and heading "Top 8"; manual list with 8 pinned → switch to 4 shows first 4 → back to 8 shows the same 8; another user sees Nina's chosen size; restore Nina's original size/mode in `finally`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Unit + `PLAYWRIGHT_PORT=<free port> pnpm exec playwright test tests/e2e/m8g-top-albums.spec.ts` PASS; existing `m3`/`p3-design-review` Top 4 specs updated where they assert "Top 4" copy.
- [ ] **Step 5:** Commit `feat(profile): Last.fm-style top albums grid with 4/8/10`.

### Task 4: Top 5 songs

**Files:**
- Create: `src/lib/data/top-tracks.ts`, `src/lib/actions/top-tracks.ts`, `src/app/(app)/u/[username]/top-tracks-section.tsx`
- Modify: `src/lib/domain/top-albums.ts` (or new `src/lib/domain/top-tracks.ts`: `TOP_TRACKS_SIZE = 5`, `type TopTracksMode = 'auto' | 'manual'`, `resolveTopTracksMode`), `src/app/(app)/u/[username]/page.tsx`, `src/app/(app)/album/[id]/tracklist-section.tsx` (pin button inside the expanded rating row), `src/lib/account/export.ts`, catalogs.
- Test: `src/lib/domain/top-tracks.test.ts`, `tests/e2e/m8g-top-tracks.spec.ts`

**Interfaces:**
- Produces:
  - `interface ProfileTopTrackItem { position: number; trackId: string; title: string; artist: string; albumId: string; albumTitle: string; coverUrl: string | null; score: number | null }`
  - `getProfileAutoTopTracks(supabase, userId): Promise<ProfileTopTrackItem[]>` — `track_ratings` of the user (RLS filters visibility), order score desc, created_at desc, track_id asc, limit 5; several songs per album allowed.
  - `getProfileManualTopTracks(supabase, userId): Promise<ProfileTopTrackItem[]>` — `profile_top_tracks` ordered by position, with the owner's score joined.
  - Actions: `pinTopTrackAction(trackId: string)`, `unpinTopTrackAction(trackId: string)`, `setTopTracksModeAction(mode: TopTracksMode)` → `{ ok: true } | { ok: false; error: string }`; pinning switches mode to 'manual', fills the first free position 1..5, errors when full or not rated; revalidate `/u/<username>` and the album page.
  - `TopTracksSection({ tracks, mode, isOwnProfile, isVisitor })`: numbered list (rank, small cover, song, artist, bar width = score/10, score at the bar end), "Automático / Escolher" control for the owner, remove buttons in manual edit mode; empty state copy for owner vs others.
- [ ] **Step 1: Failing tests** — unit: `resolveTopTracksMode`; e2e `m8g-top-tracks.spec.ts`: Nina rates 2 songs → her profile shows them ranked by score; pins one from the album rating row → mode becomes manual and the profile shows only the pinned song; visitor (logged out) sees the list on a public profile; cleanup in `finally`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; profile page places Top 5 músicas right after the albums grid.
- [ ] **Step 4:** Tests PASS.
- [ ] **Step 5:** Commit `feat(profile): Top 5 songs (auto or hand-picked)`.

### Task 5: Song ratings in the home feed

**Files:**
- Create: `supabase/migrations/<next>_m8g_home_feed_tracks.sql` (replace `public.home_feed`; latest definition is in `supabase/migrations/20261220000000_m8a_album_original_year.sql`)
- Modify: `src/lib/data/match.ts` (`getTabbedHomeFeed`), `src/lib/domain/match.ts` (feed types; `groupHomeFeedItems` keeps grouping reviews only, passes track items through in order), `src/app/(app)/page.tsx`, `home` catalogs, `database.types.ts`.
- Test: `tests/db/m8g-home-feed-tracks.test.ts`, `src/lib/domain/match.test.ts`, `tests/e2e/m8g-feed-tracks.spec.ts`

**Interfaces:**
- RPC returns existing columns plus `kind text` ('review' | 'tracks'), `track_count int`, `top_track_title text`, `top_track_score numeric`. For 'tracks' rows: `review_id` = `md5(author_id::text || album_id::text || day::text)::uuid`, `created_at` = max(`track_ratings.created_at`) of the group, `day` = `(created_at at time zone 'America/Sao_Paulo')::date` of each rating's `created_at`; top track = highest score, then earliest position. Same tab rules as reviews (tudo / grupos via shared `group_albums` / seguindo), same blind check via `track_rating_visible_to`. Keyset `(created_at, review_id) < (cursor_created_at, cursor_id)` applied to the union.
- `HomeFeedItem` becomes a union discriminated by `kind`; track item: `{ kind: 'tracks'; id; createdAt; author; album; group; trackCount; topTrack: { title; score } }`.
- Copy: one song → `"{name} deu {score} para “{track}” · {album}"`; many → `"{name} deu nota a {count} faixas de {album} · “{track}” {score}"` (en equivalents).
- [ ] **Step 1: Failing tests** — db: `12 ratings of one album the same day → one tracks row with track_count 12`; `paging with page_limit 2 over interleaved reviews/track groups returns every id exactly once`; `track group on open-round album hidden from non-rated member`; unit: `groupHomeFeedItems leaves tracks items unmerged and in order`; e2e: Theo rates two songs of an album → Nina's home shows one line with "2 faixas".
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement; apply migration to dev.
- [ ] **Step 4:** Tests PASS; existing feed specs (`p3-design-review` F12, `m4`) still pass.
- [ ] **Step 5:** Commit `feat(feed): song ratings as grouped home feed items`.

### Task 6: Blind-rule e2e

**Files:**
- Create: `tests/e2e/m8g-blind-songs.spec.ts`

- [ ] **Step 1:** Using an open demo round (see `tests/e2e/m5.spec.ts` for how to find it): a member who rated a song of the open-round album but not the album; another member who has not rated → their view of the first member's profile (Top 5 auto) and home feed shows no trace of that song; after the round is closed/restored state, cleanup in `finally`. Also check the raw HTML of the profile does not contain the song title.
- [ ] **Step 2:** Run → PASS (it guards Tasks 1, 4, 5).
- [ ] **Step 3:** Commit `test(e2e): blind rule for song ratings`.

### Task 7: Highlight the song on the album page

Depends on the other session's in-progress change that makes the "Faixas" list collapsible (uncommitted in the main checkout on 15/12). Do this task after that change is on master; rebase first.

**Files:**
- Modify: `src/app/(app)/album/[id]/tracklist-section.tsx`
- Test: `tests/e2e/m8g-song-search.spec.ts`

**Interfaces:**
- Consumes: `highlightTrackId: string | null` prop from Task 2.
- Behaviour: when set, the list starts expanded, scrolls the row into view (`scrollIntoView({ block: 'center' })`, respecting reduced motion), marks it (`data-highlighted="true"`, agulha border) and opens its rating picker with focus on it.

- [ ] **Step 1: Failing e2e** — Nina searches "Tudo Que Você Podia Ser" on the `Músicas` tab (stub or use an album already in the dev catalog; no live Deezer dependency beyond what existing specs accept) → lands on the album page with that row highlighted and the picker open → rates 9.5 → the row shows 9.5; cleanup in `finally`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** PASS, plus `m8a-tracks` and `rating-flow` still pass.
- [ ] **Step 5:** Commit `feat(album): highlight song from search`.

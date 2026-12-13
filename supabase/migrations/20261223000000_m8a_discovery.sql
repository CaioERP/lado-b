-- M8a: "Descobrir" — off-mainstream album recommendations
--
-- Adds:
--   1. public.albums.deezer_artist_id (nullable bigint + partial index) for graph seeds & artist exclusions.
--   2. public.discovery_feedback (user's 'known' / 'dislike' signals, strict owner-only RLS, no anon access).
--   3. public.discovery_snapshots (per-user cached candidate pool JSONB, strict owner-only RLS, no anon access).
--
-- Note: Both new user tables reference public.profiles(id) ON DELETE CASCADE, so public.delete_own_account()
-- automatically cleans them up when a user deletes their account.

alter table public.albums
  add column if not exists deezer_artist_id bigint null;

alter table public.albums
  drop constraint if exists albums_deezer_artist_id_positive;

alter table public.albums
  add constraint albums_deezer_artist_id_positive
  check (deezer_artist_id is null or deezer_artist_id > 0);

create index if not exists albums_deezer_artist_id_idx
  on public.albums (deezer_artist_id)
  where deezer_artist_id is not null;

-- =============================================================================
-- public.discovery_feedback
-- =============================================================================

create table if not exists public.discovery_feedback (
  user_id uuid not null references public.profiles(id) on delete cascade,
  deezer_album_id bigint not null check (deezer_album_id > 0),
  deezer_artist_id bigint null check (deezer_artist_id is null or deezer_artist_id > 0),
  kind text not null check (kind in ('known', 'dislike')),
  created_at timestamptz not null default now(),
  primary key (user_id, deezer_album_id)
);

create index if not exists discovery_feedback_user_created_idx
  on public.discovery_feedback (user_id, created_at desc);

alter table public.discovery_feedback enable row level security;

revoke all on table public.discovery_feedback from public, anon;
grant select, insert, update, delete on table public.discovery_feedback to authenticated;

drop policy if exists discovery_feedback_select_own on public.discovery_feedback;
create policy discovery_feedback_select_own
  on public.discovery_feedback
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists discovery_feedback_insert_own on public.discovery_feedback;
create policy discovery_feedback_insert_own
  on public.discovery_feedback
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists discovery_feedback_update_own on public.discovery_feedback;
create policy discovery_feedback_update_own
  on public.discovery_feedback
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists discovery_feedback_delete_own on public.discovery_feedback;
create policy discovery_feedback_delete_own
  on public.discovery_feedback
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- =============================================================================
-- public.discovery_snapshots
-- =============================================================================

create table if not exists public.discovery_snapshots (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  candidates jsonb not null,
  review_count int not null check (review_count >= 0),
  computed_at timestamptz not null default now()
);

alter table public.discovery_snapshots enable row level security;

revoke all on table public.discovery_snapshots from public, anon;
grant select, insert, update, delete on table public.discovery_snapshots to authenticated;

drop policy if exists discovery_snapshots_select_own on public.discovery_snapshots;
create policy discovery_snapshots_select_own
  on public.discovery_snapshots
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists discovery_snapshots_insert_own on public.discovery_snapshots;
create policy discovery_snapshots_insert_own
  on public.discovery_snapshots
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists discovery_snapshots_update_own on public.discovery_snapshots;
create policy discovery_snapshots_update_own
  on public.discovery_snapshots
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists discovery_snapshots_delete_own on public.discovery_snapshots;
create policy discovery_snapshots_delete_own
  on public.discovery_snapshots
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

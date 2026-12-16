-- M8g: Song search matching (`tracks.deezer_id`), Top albums grid size (4/8/10),
-- Top 5 songs (`profiles.top_tracks_mode`, `public.profile_top_tracks`), and
-- `public.track_rating_visible_to()` for blind-round-safe anon & authenticated reads.

-- 1. Track Deezer ID for matching songs from search results.
alter table public.tracks
  add column if not exists deezer_id bigint;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'tracks_deezer_id_positive_check'
      and conrelid = 'public.tracks'::regclass
  ) then
    alter table public.tracks
      add constraint tracks_deezer_id_positive_check
        check (deezer_id is null or deezer_id > 0);
  end if;
end
$$;

create unique index if not exists tracks_album_deezer_id_idx
  on public.tracks (album_id, deezer_id)
  where deezer_id is not null;

comment on column public.tracks.deezer_id is
  'Deezer track ID populated on album import or lazily on first title match from song search.';

-- 2. Profile Top albums size (4, 8, or 10) and widened position range on profile_top_albums.
alter table public.profiles
  add column if not exists top_albums_size smallint not null default 4;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_top_albums_size_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_top_albums_size_check
        check (top_albums_size in (4, 8, 10));
  end if;
end
$$;

comment on column public.profiles.top_albums_size is
  'Number of albums shown in the profile Top albums grid (4, 8, or 10; defaults to 4).';

alter table public.profile_top_albums
  drop constraint if exists profile_top_albums_position_check,
  add constraint profile_top_albums_position_check
    check (position between 1 and 10);

comment on table public.profile_top_albums is
  'Up to 10 pinned favorite albums displayed on a user profile (subset shown per profiles.top_albums_size).';

-- 3. Profile Top 5 songs mode and curated table.
alter table public.profiles
  add column if not exists top_tracks_mode text not null default 'auto';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_top_tracks_mode_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_top_tracks_mode_check
        check (top_tracks_mode in ('auto', 'manual'));
  end if;
end
$$;

comment on column public.profiles.top_tracks_mode is
  'Controls what the profile Top 5 songs slot displays: ''auto'' (5 highest-rated visible tracks) or ''manual'' (profile_top_tracks).';

create table if not exists public.profile_top_tracks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  position smallint not null,
  track_id uuid not null,
  album_id uuid not null references public.albums (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, position),
  constraint profile_top_tracks_position_check check (position between 1 and 5),
  constraint profile_top_tracks_user_track_key unique (user_id, track_id),
  constraint profile_top_tracks_track_same_album_fkey
    foreign key (track_id, album_id)
    references public.tracks (id, album_id)
    on delete cascade
);

create index if not exists profile_top_tracks_album_id_idx
  on public.profile_top_tracks (album_id);

comment on table public.profile_top_tracks is
  'Up to 5 hand-picked favorite songs displayed on a user profile. Read visibility is gated by track_rating_visible_to().';

-- 4. Visibility function for track ratings & profile_top_tracks.
-- Anti-probing: reader_id must match auth.uid() (both null for anon, or equal UUID for authenticated).
-- Authenticated readers delegate to review_visible_to(author_id, album_id, reader_id).
-- Anon readers (null) require: public profile with username, an existing track_ratings row for
-- (author, album), and the album NOT in a currently open round of any group the author belongs to.
create or replace function public.track_rating_visible_to(
  author_id uuid,
  album_id uuid,
  reader_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when author_id is null or album_id is null then false
    when reader_id is distinct from (select auth.uid()) then false
    when reader_id is null then
      exists (
        select 1
        from public.track_ratings tr
        join public.profiles p
          on p.id = tr.user_id
        where tr.user_id = track_rating_visible_to.author_id
          and tr.album_id = track_rating_visible_to.album_id
          and p.is_public = true
          and p.username is not null
      )
      and not exists (
        select 1
        from public.rounds rnd
        join public.group_members gm_author
          on gm_author.group_id = rnd.group_id
          and gm_author.user_id = track_rating_visible_to.author_id
        where rnd.album_id = track_rating_visible_to.album_id
          and rnd.opens_at is not null
          and rnd.closes_at is not null
          and rnd.opens_at <= pg_catalog.now()
          and pg_catalog.now() < rnd.closes_at
      )
    else
      public.review_visible_to(author_id, album_id, reader_id)
  end;
$$;

comment on function public.track_rating_visible_to(uuid, uuid, uuid) is
  'Single source of truth for track rating and profile_top_tracks visibility. Rejects reader_id distinct from auth.uid(). For anon (null reader): requires public profile, existing track rating on the album, and no open round for the author. For authenticated readers: delegates to review_visible_to().';

revoke all on function public.track_rating_visible_to(uuid, uuid, uuid) from public;
grant execute on function public.track_rating_visible_to(uuid, uuid, uuid) to anon, authenticated;

-- 5. Update track_ratings select policy and grant select to anon.
grant select on table public.track_ratings to anon;

drop policy if exists "Track ratings are viewable when visible to reader"
  on public.track_ratings;

create policy "Track ratings are viewable when visible to reader"
  on public.track_ratings
  for select
  to anon, authenticated
  using (public.track_rating_visible_to(user_id, album_id, (select auth.uid())));

-- 6. RLS and grants on profile_top_tracks.
alter table public.profile_top_tracks enable row level security;
revoke all on table public.profile_top_tracks from anon, authenticated;
grant select on table public.profile_top_tracks to anon;
grant select, insert, update, delete on table public.profile_top_tracks to authenticated;

create policy "Profile top tracks are viewable when visible to reader"
  on public.profile_top_tracks
  for select
  to anon, authenticated
  using (public.track_rating_visible_to(user_id, album_id, (select auth.uid())));

create policy "Users can insert own top tracks"
  on public.profile_top_tracks
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.track_ratings tr
      where tr.user_id = profile_top_tracks.user_id
        and tr.track_id = profile_top_tracks.track_id
    )
  );

create policy "Users can update own top tracks"
  on public.profile_top_tracks
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.track_ratings tr
      where tr.user_id = profile_top_tracks.user_id
        and tr.track_id = profile_top_tracks.track_id
    )
  );

create policy "Users can delete own top tracks"
  on public.profile_top_tracks
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

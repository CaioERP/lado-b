-- M8a: Public profile pages for visitors without an account (anon role).
-- Adds profiles.is_public (default true), extends review_visible_to() with the anon
-- open-round rule, and grants anon minimal read-only access to public profile data.
-- Private data (groups, group_members, group_invites, group_albums, rounds, comments,
-- reactions, notifications, listen_queue, genres, album_genres, auth.users) stays
-- inaccessible to anon.

-- 1. Opt-out privacy column on profiles (default ON per owner decision).

alter table public.profiles
  add column if not exists is_public boolean not null default true;

comment on column public.profiles.is_public is
  'Whether this profile is visible to logged-out visitors (anon) and search engines. Defaults to true.';

create index if not exists profiles_public_username_idx
  on public.profiles (username)
  where is_public = true and username is not null;

-- 2. Extend the single visibility function review_visible_to() for anon (reader_id is null).
-- Anti-probing: reader_id must match auth.uid() (both null for anon, or equal UUID for authenticated).
-- For anon (auth.uid() is null and reader_id is null):
--   visible ONLY if author has a public profile with a username AND the album is NOT
--   in any currently open round (opens_at <= now() < closes_at) of any group the author belongs to.
-- For authenticated readers: exact M5 blind-round rule is unchanged.

create or replace function public.review_visible_to(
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
        from public.profiles p
        where p.id = review_visible_to.author_id
          and p.is_public = true
          and p.username is not null
      )
      and not exists (
        select 1
        from public.rounds rnd
        join public.group_members gm_author
          on gm_author.group_id = rnd.group_id
          and gm_author.user_id = review_visible_to.author_id
        where rnd.album_id = review_visible_to.album_id
          and rnd.opens_at is not null
          and rnd.closes_at is not null
          and rnd.opens_at <= pg_catalog.now()
          and pg_catalog.now() < rnd.closes_at
      )
    when reader_id = author_id then true
    when not exists (
      select 1
      from public.rounds rnd
      join public.group_members gm_author
        on gm_author.group_id = rnd.group_id
        and gm_author.user_id = review_visible_to.author_id
      join public.group_members gm_reader
        on gm_reader.group_id = rnd.group_id
        and gm_reader.user_id = review_visible_to.reader_id
      where rnd.album_id = review_visible_to.album_id
        and rnd.opens_at is not null
        and rnd.closes_at is not null
        and rnd.opens_at <= pg_catalog.now()
        and pg_catalog.now() < rnd.closes_at
    ) then true
    else exists (
      select 1
      from public.reviews reader_rev
      where reader_rev.user_id = review_visible_to.reader_id
        and reader_rev.album_id = review_visible_to.album_id
    )
  end;
$$;

comment on function public.review_visible_to(uuid, uuid, uuid) is
  'Single source of truth for review visibility. Rejects reader_id distinct from auth.uid(). For anon (null reader), hides private profiles and any review of an album in a currently open round of any group the author belongs to. For authenticated readers, enforces the M5 shared-group blind-round rule.';

revoke all on function public.review_visible_to(uuid, uuid, uuid) from public;
grant execute on function public.review_visible_to(uuid, uuid, uuid) to anon, authenticated;

-- 3. Minimal read-only grants and RLS policies for anon on public profile tables/views.

-- Profiles: anon sees only public profiles that completed username onboarding.
grant select on table public.profiles to anon;

create policy "Public profiles are viewable by anon"
  on public.profiles
  for select
  to anon
  using (is_public = true and username is not null);

-- Follows: anon sees only follow edges where BOTH endpoints are public profiles,
-- so private profiles cannot be enumerated via follower/following lists or counts.
grant select on table public.follows to anon;

create policy "Public follows are viewable by anon"
  on public.follows
  for select
  to anon
  using (
    exists (
      select 1
      from public.profiles p_follower
      where p_follower.id = follows.follower_id
        and p_follower.is_public = true
        and p_follower.username is not null
    )
    and exists (
      select 1
      from public.profiles p_followee
      where p_followee.id = follows.followee_id
        and p_followee.is_public = true
        and p_followee.username is not null
    )
  );

-- Security-invoker view: respects profiles and follows RLS for anon.
grant select on table public.profile_follow_counts to anon;

-- Catalog metadata needed to display public reviews and Top 4 (albums + favorite track title).
grant select on table public.albums to anon;

create policy "Albums are viewable by anon"
  on public.albums
  for select
  to anon
  using (true);

grant select on table public.tracks to anon;

create policy "Tracks are viewable by anon"
  on public.tracks
  for select
  to anon
  using (true);

-- Reviews: gated strictly by review_visible_to(user_id, album_id, auth.uid()).
grant select on table public.reviews to anon;

create policy "Public reviews are viewable by anon when not in an open round"
  on public.reviews
  for select
  to anon
  using (public.review_visible_to(user_id, album_id, (select auth.uid())));

-- Review tags: follow parent review visibility via review_visible_to().
grant select on table public.review_tags to anon;

create policy "Public review tags are viewable by anon when parent review is visible"
  on public.review_tags
  for select
  to anon
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_tags.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

-- Top 4: gated by review_visible_to() so private profiles AND albums in open rounds stay hidden.
grant select on table public.profile_top_albums to anon;

create policy "Public top albums are viewable by anon when not in an open round"
  on public.profile_top_albums
  for select
  to anon
  using (public.review_visible_to(user_id, album_id, (select auth.uid())));

-- Security-invoker stats views: automatically enforce profiles + reviews RLS for anon.
grant select on table public.profile_review_stats to anon;
grant select on table public.profile_score_distribution to anon;

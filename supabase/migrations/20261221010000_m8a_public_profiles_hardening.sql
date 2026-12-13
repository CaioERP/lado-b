-- Hardening for M8a public profiles (review of 20261221000000_m8a_public_profiles.sql).
--
-- 1. Probing leak: anon must be able to EXECUTE review_visible_to() (RLS policies call it), so a
--    visitor could call it directly as review_visible_to(<author>, <any album>, null) and learn
--    whether that album is in an open round of one of the author's groups, even for albums the
--    author never reviewed. The anon branch now also requires the review to exist: "false" then
--    means "not reviewed, private, or hidden" indistinguishably, and "true" only confirms a
--    review that the public profile already shows.
--
-- 2. Top 4 for anon used review_visible_to(), which (after fix 1) would hide Top 4 albums the
--    author hasn't reviewed. Logged-in readers see any Top 4 (M2 policy `using (true)`); Top 4 is
--    a favorites list, not a score, so visitors get the same: visible when the profile is public.
--
-- The authenticated branch is byte-for-byte the M5 rule.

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
        from public.reviews r
        join public.profiles p
          on p.id = r.user_id
        where r.user_id = review_visible_to.author_id
          and r.album_id = review_visible_to.album_id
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
  'Single source of truth for review visibility. Rejects reader_id distinct from auth.uid(). For anon (null reader): only existing reviews of public profiles, hidden while the album is in an open round of any group the author belongs to (no probing of unreviewed albums). For authenticated readers: the M5 shared-group blind-round rule.';

revoke all on function public.review_visible_to(uuid, uuid, uuid) from public;
grant execute on function public.review_visible_to(uuid, uuid, uuid) to anon, authenticated;

drop policy if exists "Public top albums are viewable by anon when not in an open round"
  on public.profile_top_albums;

create policy "Public top albums are viewable by anon"
  on public.profile_top_albums
  for select
  to anon
  using (
    exists (
      select 1
      from public.profiles p
      where p.id = profile_top_albums.user_id
        and p.is_public = true
        and p.username is not null
    )
  );

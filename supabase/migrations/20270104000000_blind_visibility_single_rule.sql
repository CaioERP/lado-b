-- Medição comparativa no dev (explain analyze select count(*) from public.reviews como nina)
-- mostrou regressão > 2x ao extrair o predicado de rodada aberta para um helper chamado por linha
-- (mediana 38.2–59.4 ms com helper vs 4.1–12.0 ms nas definições diretas, mesmo sem SECURITY DEFINER
-- nos helpers internos). Por isso esta migração restaura as definições originais das três funções
-- e remove o helper temporário _album_in_open_round(), mantendo a tabela-verdade em tests/db/blind-visibility.test.ts.

-- 1. Restaura _is_review_visible_to_internal (20261216000000_m6_social.sql).
create or replace function public._is_review_visible_to_internal(
  p_author_id uuid,
  p_album_id uuid,
  p_reader_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_author_id is null or p_album_id is null or p_reader_id is null then false
    when p_reader_id = p_author_id then true
    when not exists (
      select 1
      from public.rounds rnd
      join public.group_members gm_author
        on gm_author.group_id = rnd.group_id
        and gm_author.user_id = p_author_id
      join public.group_members gm_reader
        on gm_reader.group_id = rnd.group_id
        and gm_reader.user_id = p_reader_id
      where rnd.album_id = p_album_id
        and rnd.opens_at is not null
        and rnd.closes_at is not null
        and rnd.opens_at <= pg_catalog.now()
        and pg_catalog.now() < rnd.closes_at
    ) then true
    else exists (
      select 1
      from public.reviews reader_rev
      where reader_rev.user_id = p_reader_id
        and reader_rev.album_id = p_album_id
    )
  end;
$$;

revoke all on function public._is_review_visible_to_internal(uuid, uuid, uuid) from public, anon, authenticated;

-- 2. Restaura review_visible_to (20261221010000_m8a_public_profiles_hardening.sql).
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

-- 3. Restaura track_rating_visible_to (20261228000000_m8g_songs_and_tops.sql).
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

-- 4. Remove o helper temporário.
drop function if exists public._album_in_open_round(uuid, uuid, uuid);

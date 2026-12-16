-- M8g: Extend `public.home_feed` to include per-track ratings grouped by
-- (author, album, America/Sao_Paulo calendar day) alongside album reviews,
-- enforcing `track_rating_visible_to()` and keyset pagination on the union.

drop function if exists public.home_feed(text, int, timestamptz, uuid);

create function public.home_feed(
  feed_tab text default 'tudo',
  page_limit int default 30,
  cursor_created_at timestamptz default null,
  cursor_id uuid default null
)
returns table (
  review_id uuid,
  score numeric(3, 1),
  body text,
  tags text[],
  created_at timestamptz,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_avatar_color text,
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  group_id uuid,
  group_name text,
  kind text,
  track_count int,
  top_track_title text,
  top_track_score numeric(3, 1)
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      (select auth.uid()) as viewer_id,
      case
        when pg_catalog.lower(coalesce(feed_tab, 'tudo')) in ('tudo', 'grupos', 'seguindo')
          then pg_catalog.lower(feed_tab)
        else 'tudo'
      end as tab,
      least(greatest(coalesce(page_limit, 30), 1), 51) as lim
  ),
  viewer_follows as (
    select f.followee_id as user_id
    from public.follows f
    cross join params pr
    where f.follower_id = pr.viewer_id
  ),
  viewer_groups as (
    select gm.group_id
    from public.group_members gm
    cross join params pr
    where gm.user_id = pr.viewer_id
  ),
  group_peers as (
    select distinct gm.user_id
    from public.group_members gm
    join viewer_groups vg
      on vg.group_id = gm.group_id
    cross join params pr
    where gm.user_id <> pr.viewer_id
  ),
  review_rows as (
    select
      r.id as review_id,
      r.score,
      r.body,
      coalesce(
        (
          select pg_catalog.array_agg(rt.tag order by rt.tag)
          from public.review_tags rt
          where rt.review_id = r.id
        ),
        '{}'::text[]
      ) as tags,
      r.created_at,
      p.id as author_id,
      p.username::text as author_username,
      p.display_name as author_display_name,
      p.avatar_url as author_avatar_url,
      p.avatar_color as author_avatar_color,
      a.id as album_id,
      a.title as album_title,
      a.artist as album_artist,
      coalesce(a.original_year, a.year) as album_year,
      a.cover_url as album_cover_url,
      case when pr.tab = 'seguindo' then null::uuid else shared_grp.group_id end as group_id,
      case when pr.tab = 'seguindo' then null::text else shared_grp.group_name end as group_name,
      'review'::text as kind,
      null::int as track_count,
      null::text as top_track_title,
      null::numeric(3, 1) as top_track_score
    from params pr
    join public.reviews r
      on pr.viewer_id is not null
      and r.user_id <> pr.viewer_id
    join public.profiles p
      on p.id = r.user_id
      and p.username is not null
    join public.albums a
      on a.id = r.album_id
    left join lateral (
      select
        g.id as group_id,
        g.name as group_name
      from viewer_groups vg
      join public.group_albums ga
        on ga.group_id = vg.group_id
        and ga.album_id = r.album_id
      join public.group_members gm_author
        on gm_author.group_id = vg.group_id
        and gm_author.user_id = r.user_id
      join public.groups g
        on g.id = vg.group_id
      order by ga.added_at desc, g.name asc
      limit 1
    ) shared_grp on true
    where
      (
        (
          pr.tab = 'seguindo'
          and exists (select 1 from viewer_follows vf where vf.user_id = r.user_id)
        )
        or (
          pr.tab = 'grupos'
          and shared_grp.group_id is not null
        )
        or (
          pr.tab = 'tudo'
          and (
            exists (select 1 from viewer_follows vf where vf.user_id = r.user_id)
            or exists (select 1 from group_peers gp where gp.user_id = r.user_id)
          )
        )
      )
  ),
  visible_track_ratings as (
    select
      tr.user_id,
      tr.album_id,
      tr.track_id,
      tr.score,
      tr.created_at,
      (tr.created_at at time zone 'America/Sao_Paulo')::date as sp_day,
      t.title as track_title,
      row_number() over (
        partition by
          tr.user_id,
          tr.album_id,
          (tr.created_at at time zone 'America/Sao_Paulo')::date
        order by
          tr.score desc,
          t.disc_number asc,
          t.position asc,
          tr.track_id asc
      ) as rn
    from params pr
    join public.track_ratings tr
      on pr.viewer_id is not null
      and tr.user_id <> pr.viewer_id
    join public.tracks t
      on t.id = tr.track_id
      and t.album_id = tr.album_id
    where public.track_rating_visible_to(tr.user_id, tr.album_id, pr.viewer_id)
  ),
  track_groups as (
    select
      vtr.user_id,
      vtr.album_id,
      vtr.sp_day,
      pg_catalog.md5(
        vtr.user_id::text || vtr.album_id::text || vtr.sp_day::text
      )::uuid as synthetic_id,
      max(vtr.created_at) as created_at,
      count(*)::int as track_count,
      max(case when vtr.rn = 1 then vtr.track_title end) as top_track_title,
      max(case when vtr.rn = 1 then vtr.score end) as top_track_score
    from visible_track_ratings vtr
    group by vtr.user_id, vtr.album_id, vtr.sp_day
  ),
  track_rows as (
    select
      tg.synthetic_id as review_id,
      null::numeric(3, 1) as score,
      null::text as body,
      '{}'::text[] as tags,
      tg.created_at,
      p.id as author_id,
      p.username::text as author_username,
      p.display_name as author_display_name,
      p.avatar_url as author_avatar_url,
      p.avatar_color as author_avatar_color,
      a.id as album_id,
      a.title as album_title,
      a.artist as album_artist,
      coalesce(a.original_year, a.year) as album_year,
      a.cover_url as album_cover_url,
      case when pr.tab = 'seguindo' then null::uuid else shared_grp.group_id end as group_id,
      case when pr.tab = 'seguindo' then null::text else shared_grp.group_name end as group_name,
      'tracks'::text as kind,
      tg.track_count,
      tg.top_track_title,
      tg.top_track_score
    from params pr
    join track_groups tg on pr.viewer_id is not null
    join public.profiles p
      on p.id = tg.user_id
      and p.username is not null
    join public.albums a
      on a.id = tg.album_id
    left join lateral (
      select
        g.id as group_id,
        g.name as group_name
      from viewer_groups vg
      join public.group_albums ga
        on ga.group_id = vg.group_id
        and ga.album_id = tg.album_id
      join public.group_members gm_author
        on gm_author.group_id = vg.group_id
        and gm_author.user_id = tg.user_id
      join public.groups g
        on g.id = vg.group_id
      order by ga.added_at desc, g.name asc
      limit 1
    ) shared_grp on true
    where
      (
        (
          pr.tab = 'seguindo'
          and exists (select 1 from viewer_follows vf where vf.user_id = tg.user_id)
        )
        or (
          pr.tab = 'grupos'
          and shared_grp.group_id is not null
        )
        or (
          pr.tab = 'tudo'
          and (
            exists (select 1 from viewer_follows vf where vf.user_id = tg.user_id)
            or exists (select 1 from group_peers gp where gp.user_id = tg.user_id)
          )
        )
      )
  ),
  combined as (
    select * from review_rows
    union all
    select * from track_rows
  )
  select
    c.review_id,
    c.score,
    c.body,
    c.tags,
    c.created_at,
    c.author_id,
    c.author_username,
    c.author_display_name,
    c.author_avatar_url,
    c.author_avatar_color,
    c.album_id,
    c.album_title,
    c.album_artist,
    c.album_year,
    c.album_cover_url,
    c.group_id,
    c.group_name,
    c.kind,
    c.track_count,
    c.top_track_title,
    c.top_track_score
  from combined c
  where
    cursor_created_at is null
    or cursor_id is null
    or (c.created_at, c.review_id) < (cursor_created_at, cursor_id)
  order by c.created_at desc, c.review_id desc
  limit (select lim from params);
$$;

comment on function public.home_feed(text, int, timestamptz, uuid) is
  'Tabbed keyset-paginated home feed returning album reviews and per-(author, album, Sao Paulo day) track-rating groups, respecting review_visible_to() and track_rating_visible_to().';

revoke all on function public.home_feed(text, int, timestamptz, uuid) from public, anon;
grant execute on function public.home_feed(text, int, timestamptz, uuid) to authenticated;

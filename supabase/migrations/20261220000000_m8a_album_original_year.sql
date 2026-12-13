-- M8a: Original release year via MusicBrainz on public.albums, plus updating
-- read views and SQL functions to return coalesce(a.original_year, a.year).

alter table public.albums
  add column if not exists original_year smallint,
  add column if not exists musicbrainz_release_group_id uuid,
  add column if not exists musicbrainz_checked_at timestamptz;

alter table public.albums
  drop constraint if exists albums_original_year_range_check,
  add constraint albums_original_year_range_check
    check (original_year is null or (original_year >= 1900 and original_year <= 2100));

comment on column public.albums.original_year is
  'Original first-release year enriched asynchronously from MusicBrainz release-group first-release-date.';
comment on column public.albums.musicbrainz_release_group_id is
  'Matched MusicBrainz release-group MBID used to populate original_year.';
comment on column public.albums.musicbrainz_checked_at is
  'Timestamp of the last completed MusicBrainz lookup (set on match or confirmed no-match; null while unchecked or after transient error).';

create index if not exists albums_musicbrainz_unchecked_idx
  on public.albums (created_at)
  where musicbrainz_checked_at is null;

-- Update views and SQL functions that expose album year so they always prefer
-- coalesce(a.original_year, a.year). Signatures and grants remain identical.

create or replace view public.group_album_stats
with (security_invoker = true) as
select
  ga.group_id,
  ga.album_id,
  ga.added_by,
  ga.added_at,
  ga.note,
  a.deezer_id,
  a.title,
  a.artist,
  coalesce(a.original_year, a.year) as year,
  a.cover_url,
  adder.username::text as added_by_username,
  adder.display_name as added_by_display_name,
  (
    select count(*)::int
    from public.group_members gm_count
    where gm_count.group_id = ga.group_id
  ) as member_count,
  count(r.id)::int as rated_count,
  case
    when count(r.id) >= 2 then round(avg(r.score)::numeric, 2)::numeric(4, 2)
    else null
  end as average_score,
  max(
    case
      when r.user_id = (select auth.uid()) then r.score
      else null
    end
  ) as viewer_score
from public.group_albums ga
join public.albums a
  on a.id = ga.album_id
left join public.profiles adder
  on adder.id = ga.added_by
left join public.group_members gm
  on gm.group_id = ga.group_id
left join public.reviews r
  on r.album_id = ga.album_id
  and r.user_id = gm.user_id
group by
  ga.group_id,
  ga.album_id,
  ga.added_by,
  ga.added_at,
  ga.note,
  a.deezer_id,
  a.title,
  a.artist,
  a.original_year,
  a.year,
  a.cover_url,
  adder.username,
  adder.display_name;

create or replace function public.match_details(u uuid, v uuid)
returns table (
  agreements jsonb,
  clashes jsonb,
  common_genres jsonb,
  divergent_genres jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  with user_means as (
    select
      public.smoothed_mean(u) as mu_u,
      public.smoothed_mean(v) as mu_v
  ),
  common_albums as (
    select
      a.id as album_id,
      a.title,
      a.artist,
      coalesce(a.original_year, a.year) as year,
      a.cover_url,
      ru.score::double precision as score_u,
      rv.score::double precision as score_v,
      (
        0.75 * pg_catalog.abs(
          (ru.score::double precision - um.mu_u) - (rv.score::double precision - um.mu_v)
        )
        + 0.25 * pg_catalog.abs(ru.score::double precision - rv.score::double precision)
      ) as d,
      pg_catalog.abs(ru.score::double precision - rv.score::double precision) as abs_diff
    from public.reviews ru
    join public.reviews rv
      on rv.album_id = ru.album_id
      and rv.user_id = v
    join public.albums a
      on a.id = ru.album_id
    cross join user_means um
    where ru.user_id = u
  ),
  top_agreements as (
    select
      ca.album_id,
      ca.title,
      ca.artist,
      ca.year,
      ca.cover_url,
      ca.score_u,
      ca.score_v,
      ca.d,
      ca.abs_diff
    from common_albums ca
    where ca.d <= 1.5
    order by ca.d asc, ca.abs_diff asc, ca.title asc
    limit 5
  ),
  top_clashes as (
    select
      ca.album_id,
      ca.title,
      ca.artist,
      ca.year,
      ca.cover_url,
      ca.score_u,
      ca.score_v,
      ca.d,
      ca.abs_diff
    from common_albums ca
    where ca.abs_diff >= 1.5
    order by ca.abs_diff desc, ca.d desc, ca.title asc
    limit 5
  ),
  gp_u as (
    select gp.genre_id, gp.slug, gp.name, gp.source, gp.affinity
    from public.genre_profile(u) gp
  ),
  gp_v as (
    select gp.genre_id, gp.slug, gp.name, gp.source, gp.affinity
    from public.genre_profile(v) gp
  ),
  shared_genres as (
    select
      a.genre_id,
      a.slug,
      a.name,
      a.source,
      a.affinity as affinity_u,
      b.affinity as affinity_v
    from gp_u a
    join gp_v b
      on b.genre_id = a.genre_id
  ),
  top_common_genres as (
    select
      sg.genre_id,
      sg.slug,
      sg.name,
      sg.source,
      sg.affinity_u,
      sg.affinity_v
    from shared_genres sg
    where sg.affinity_u > 0.0
      and sg.affinity_v > 0.0
    order by (sg.affinity_u * sg.affinity_v) desc, (sg.affinity_u + sg.affinity_v) desc, sg.name asc
    limit 5
  ),
  top_divergent_genres as (
    select
      sg.genre_id,
      sg.slug,
      sg.name,
      sg.source,
      sg.affinity_u,
      sg.affinity_v
    from shared_genres sg
    where (sg.affinity_u > 0.0 and sg.affinity_v < 0.0)
       or (sg.affinity_u < 0.0 and sg.affinity_v > 0.0)
    order by pg_catalog.abs(sg.affinity_u - sg.affinity_v) desc,
             pg_catalog.abs(sg.affinity_u * sg.affinity_v) desc,
             sg.name asc
    limit 5
  )
  select
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'album_id', ta.album_id,
            'title', ta.title,
            'artist', ta.artist,
            'year', ta.year,
            'cover_url', ta.cover_url,
            'score_u', ta.score_u,
            'score_v', ta.score_v,
            'd', ta.d,
            'abs_diff', ta.abs_diff
          )
          order by ta.d asc, ta.abs_diff asc, ta.title asc
        )
        from top_agreements ta
      ),
      '[]'::jsonb
    ) as agreements,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'album_id', tc.album_id,
            'title', tc.title,
            'artist', tc.artist,
            'year', tc.year,
            'cover_url', tc.cover_url,
            'score_u', tc.score_u,
            'score_v', tc.score_v,
            'd', tc.d,
            'abs_diff', tc.abs_diff
          )
          order by tc.abs_diff desc, tc.d desc, tc.title asc
        )
        from top_clashes tc
      ),
      '[]'::jsonb
    ) as clashes,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'genre_id', tcg.genre_id,
            'slug', tcg.slug,
            'name', tcg.name,
            'source', tcg.source,
            'affinity_u', tcg.affinity_u,
            'affinity_v', tcg.affinity_v
          )
          order by (tcg.affinity_u * tcg.affinity_v) desc, (tcg.affinity_u + tcg.affinity_v) desc, tcg.name asc
        )
        from top_common_genres tcg
      ),
      '[]'::jsonb
    ) as common_genres,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'genre_id', tdg.genre_id,
            'slug', tdg.slug,
            'name', tdg.name,
            'source', tdg.source,
            'affinity_u', tdg.affinity_u,
            'affinity_v', tdg.affinity_v
          )
          order by pg_catalog.abs(tdg.affinity_u - tdg.affinity_v) desc,
                   pg_catalog.abs(tdg.affinity_u * tdg.affinity_v) desc,
                   tdg.name asc
        )
        from top_divergent_genres tdg
      ),
      '[]'::jsonb
    ) as divergent_genres;
$$;

create or replace function public.home_feed(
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
  group_name text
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
        when lower(coalesce(feed_tab, 'tudo')) in ('tudo', 'grupos', 'seguindo')
          then lower(feed_tab)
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
  )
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
    case when pr.tab = 'seguindo' then null::text else shared_grp.group_name end as group_name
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
      cursor_created_at is null
      or cursor_id is null
      or (r.created_at, r.id) < (cursor_created_at, cursor_id)
    )
    and (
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
  order by r.created_at desc, r.id desc
  limit (select lim from params);
$$;

create or replace function public.group_polemica(target_group_id uuid)
returns table (
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  rating_count int,
  stddev double precision,
  mean_score double precision,
  min_score numeric(3, 1),
  max_score numeric(3, 1),
  spread numeric(3, 1),
  min_user_id uuid,
  min_username text,
  min_display_name text,
  max_user_id uuid,
  max_username text,
  max_display_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with visible_members as (
    select gm.user_id
    from public.group_members gm
    where gm.group_id = target_group_id
  ),
  group_album_pool as (
    select ga.album_id
    from public.group_albums ga
    where ga.group_id = target_group_id
    union
    select rnd.album_id
    from public.rounds rnd
    where rnd.group_id = target_group_id
      and rnd.album_id is not null
  ),
  visible_ratings as (
    select
      r.album_id,
      r.user_id,
      r.score,
      r.created_at,
      p.username::text as username,
      p.display_name
    from group_album_pool gap
    join public.reviews r
      on r.album_id = gap.album_id
    join visible_members vm
      on vm.user_id = r.user_id
    join public.profiles p
      on p.id = r.user_id
    where p.username is not null
  ),
  album_stats as (
    select
      vr.album_id,
      count(*)::int as rating_count,
      stddev_pop(vr.score::double precision) as stddev,
      avg(vr.score::double precision) as mean_score,
      min(vr.score) as min_score,
      max(vr.score) as max_score,
      (max(vr.score) - min(vr.score))::numeric(3, 1) as spread
    from visible_ratings vr
    group by vr.album_id
    having count(*) >= 3
      and stddev_pop(vr.score::double precision) > 0
  ),
  ranked as (
    select
      st.*,
      a.title as album_title,
      a.artist as album_artist,
      coalesce(a.original_year, a.year) as album_year,
      a.cover_url as album_cover_url
    from album_stats st
    join public.albums a
      on a.id = st.album_id
    order by st.stddev desc, st.spread desc, st.rating_count desc, a.title asc
    limit 1
  )
  select
    rk.album_id,
    rk.album_title,
    rk.album_artist,
    rk.album_year,
    rk.album_cover_url,
    rk.rating_count,
    rk.stddev,
    rk.mean_score,
    rk.min_score,
    rk.max_score,
    rk.spread,
    low_rater.user_id as min_user_id,
    low_rater.username as min_username,
    low_rater.display_name as min_display_name,
    high_rater.user_id as max_user_id,
    high_rater.username as max_username,
    high_rater.display_name as max_display_name
  from ranked rk
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rk.album_id
      and vr.score = rk.min_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) low_rater on true
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rk.album_id
      and vr.score = rk.max_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) high_rater on true;
$$;

create or replace function public.round_polemica(target_round_id uuid)
returns table (
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  rating_count int,
  stddev double precision,
  mean_score double precision,
  min_score numeric(3, 1),
  max_score numeric(3, 1),
  spread numeric(3, 1),
  min_user_id uuid,
  min_username text,
  min_display_name text,
  max_user_id uuid,
  max_username text,
  max_display_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with target_round as (
    select rnd.id, rnd.group_id, rnd.album_id
    from public.rounds rnd
    where rnd.id = target_round_id
      and rnd.album_id is not null
  ),
  visible_ratings as (
    select
      tr.album_id,
      r.user_id,
      r.score,
      r.created_at,
      p.username::text as username,
      p.display_name
    from target_round tr
    join public.group_members gm
      on gm.group_id = tr.group_id
    join public.reviews r
      on r.album_id = tr.album_id
      and r.user_id = gm.user_id
    join public.profiles p
      on p.id = r.user_id
    where p.username is not null
  ),
  round_stats as (
    select
      vr.album_id,
      count(*)::int as rating_count,
      stddev_pop(vr.score::double precision) as stddev,
      avg(vr.score::double precision) as mean_score,
      min(vr.score) as min_score,
      max(vr.score) as max_score,
      (max(vr.score) - min(vr.score))::numeric(3, 1) as spread
    from visible_ratings vr
    group by vr.album_id
    having count(*) >= 3
      and stddev_pop(vr.score::double precision) > 0
  )
  select
    rs.album_id,
    a.title as album_title,
    a.artist as album_artist,
    coalesce(a.original_year, a.year) as album_year,
    a.cover_url as album_cover_url,
    rs.rating_count,
    rs.stddev,
    rs.mean_score,
    rs.min_score,
    rs.max_score,
    rs.spread,
    low_rater.user_id as min_user_id,
    low_rater.username as min_username,
    low_rater.display_name as min_display_name,
    high_rater.user_id as max_user_id,
    high_rater.username as max_username,
    high_rater.display_name as max_display_name
  from round_stats rs
  join public.albums a
    on a.id = rs.album_id
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rs.album_id
      and vr.score = rs.min_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) low_rater on true
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rs.album_id
      and vr.score = rs.max_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) high_rater on true;
$$;

create or replace function public.personal_retrospective(
  period_key text default 'mes',
  ref_time timestamptz default pg_catalog.now()
)
returns table (
  normalized_period text,
  period_start timestamptz,
  period_end timestamptz,
  review_count int,
  average_score double precision,
  best_album jsonb,
  worst_album jsonb,
  score_distribution jsonb,
  top_genres jsonb,
  top_match jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ctx as (
    select
      (select auth.uid()) as viewer_id,
      b.normalized_period,
      b.period_start,
      b.period_end
    from public.retrospective_period_bounds(period_key, ref_time) b
    where (select auth.uid()) is not null
  ),
  period_reviews as (
    select
      r.id as review_id,
      r.album_id,
      r.score,
      r.created_at,
      a.title,
      a.artist,
      coalesce(a.original_year, a.year) as year,
      a.cover_url
    from ctx
    join public.reviews r
      on r.user_id = ctx.viewer_id
    join public.albums a
      on a.id = r.album_id
    where (ctx.period_start is null or r.created_at >= ctx.period_start)
      and (ctx.period_end is null or r.created_at < ctx.period_end)
  ),
  summary as (
    select
      count(*)::int as review_count,
      avg(pr.score::double precision) as average_score
    from period_reviews pr
  ),
  best_row as (
    select
      pr.album_id,
      pr.title,
      pr.artist,
      pr.year,
      pr.cover_url,
      pr.score::double precision as score
    from period_reviews pr
    order by pr.score desc, pr.created_at desc, pr.title asc, pr.album_id asc
    limit 1
  ),
  worst_row as (
    select
      pr.album_id,
      pr.title,
      pr.artist,
      pr.year,
      pr.cover_url,
      pr.score::double precision as score
    from period_reviews pr
    where not exists (
      select 1 from best_row br where br.album_id = pr.album_id
    )
    order by pr.score asc, pr.created_at desc, pr.title asc, pr.album_id asc
    limit 1
  ),
  dist_rows as (
    select
      pr.score::double precision as score,
      count(*)::int as count
    from period_reviews pr
    group by pr.score
    order by pr.score asc
  ),
  genre_rows as (
    select
      g.id as genre_id,
      g.slug,
      g.name,
      count(distinct pr.album_id)::int as album_count,
      avg(pr.score::double precision) as avg_score
    from period_reviews pr
    join public.album_genres ag
      on ag.album_id = pr.album_id
    join public.genres g
      on g.id = ag.genre_id
    group by g.id, g.slug, g.name
    order by count(distinct pr.album_id) desc, avg(pr.score::double precision) desc, g.name asc
    limit 5
  ),
  period_peers as (
    select
      r_other.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      p.avatar_color,
      count(distinct r_other.album_id)::int as shared_in_period
    from ctx
    join period_reviews pr on true
    join public.reviews r_other
      on r_other.album_id = pr.album_id
      and r_other.user_id <> ctx.viewer_id
    join public.profiles p
      on p.id = r_other.user_id
    where p.username is not null
    group by r_other.user_id, p.username, p.display_name, p.avatar_url, p.avatar_color
  ),
  best_match as (
    select
      pp.user_id,
      pp.username,
      pp.display_name,
      pp.avatar_url,
      pp.avatar_color,
      mb.final_match,
      mb.common_count,
      pp.shared_in_period
    from ctx
    join period_peers pp on true
    cross join lateral public.match_between(ctx.viewer_id, pp.user_id) mb
    where mb.final_match is not null
    order by mb.final_match desc, pp.shared_in_period desc, mb.common_count desc, pp.username asc, pp.user_id asc
    limit 1
  )
  select
    ctx.normalized_period,
    ctx.period_start,
    ctx.period_end,
    s.review_count,
    s.average_score,
    (
      select pg_catalog.jsonb_build_object(
        'album_id', br.album_id,
        'title', br.title,
        'artist', br.artist,
        'year', br.year,
        'cover_url', br.cover_url,
        'score', br.score
      )
      from best_row br
    ) as best_album,
    (
      select pg_catalog.jsonb_build_object(
        'album_id', wr.album_id,
        'title', wr.title,
        'artist', wr.artist,
        'year', wr.year,
        'cover_url', wr.cover_url,
        'score', wr.score
      )
      from worst_row wr
    ) as worst_album,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('score', dr.score, 'count', dr.count)
          order by dr.score asc
        )
        from dist_rows dr
      ),
      '[]'::jsonb
    ) as score_distribution,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'genre_id', gr.genre_id,
            'slug', gr.slug,
            'name', gr.name,
            'album_count', gr.album_count,
            'avg_score', gr.avg_score
          )
          order by gr.album_count desc, gr.avg_score desc, gr.name asc
        )
        from genre_rows gr
      ),
      '[]'::jsonb
    ) as top_genres,
    (
      select pg_catalog.jsonb_build_object(
        'user_id', bm.user_id,
        'username', bm.username,
        'display_name', bm.display_name,
        'avatar_url', bm.avatar_url,
        'avatar_color', bm.avatar_color,
        'final_match', bm.final_match,
        'common_count', bm.common_count,
        'shared_in_period', bm.shared_in_period
      )
      from best_match bm
    ) as top_match
  from ctx
  cross join summary s;
$$;

create or replace function public.group_retrospective(
  target_group_id uuid,
  period_key text default 'mes',
  ref_time timestamptz default pg_catalog.now()
)
returns table (
  normalized_period text,
  period_start timestamptz,
  period_end timestamptz,
  review_count int,
  average_score double precision,
  best_album jsonb,
  worst_album jsonb,
  score_distribution jsonb,
  top_genres jsonb,
  most_active_member jsonb,
  round_results jsonb,
  polemica jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ctx as (
    select
      target_group_id as group_id,
      coalesce(ref_time, pg_catalog.now()) as effective_ref,
      b.normalized_period,
      b.period_start,
      b.period_end
    from public.retrospective_period_bounds(period_key, ref_time) b
    where target_group_id is not null
      and (select auth.uid()) is not null
      and exists (
        select 1
        from public.group_members gm
        where gm.group_id = target_group_id
          and gm.user_id = (select auth.uid())
      )
  ),
  visible_members as (
    select
      gm.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      p.avatar_color
    from ctx
    join public.group_members gm
      on gm.group_id = ctx.group_id
    join public.profiles p
      on p.id = gm.user_id
    where p.username is not null
  ),
  group_album_pool as (
    select ga.album_id
    from ctx
    join public.group_albums ga
      on ga.group_id = ctx.group_id
    union
    select rnd.album_id
    from ctx
    join public.rounds rnd
      on rnd.group_id = ctx.group_id
    where rnd.album_id is not null
  ),
  period_reviews as (
    select
      r.id as review_id,
      r.user_id,
      r.album_id,
      r.score,
      r.created_at,
      vm.username,
      vm.display_name,
      vm.avatar_url,
      vm.avatar_color,
      a.title,
      a.artist,
      coalesce(a.original_year, a.year) as year,
      a.cover_url
    from ctx
    join group_album_pool gap on true
    join public.reviews r
      on r.album_id = gap.album_id
    join visible_members vm
      on vm.user_id = r.user_id
    join public.albums a
      on a.id = r.album_id
    where (ctx.period_start is null or r.created_at >= ctx.period_start)
      and (ctx.period_end is null or r.created_at < ctx.period_end)
  ),
  summary as (
    select
      count(*)::int as review_count,
      avg(pr.score::double precision) as average_score
    from period_reviews pr
  ),
  album_agg as (
    select
      pr.album_id,
      pr.title,
      pr.artist,
      pr.year,
      pr.cover_url,
      avg(pr.score::double precision) as avg_score,
      count(*)::int as rating_count,
      stddev_pop(pr.score::double precision) as stddev,
      min(pr.score) as min_score,
      max(pr.score) as max_score,
      (max(pr.score) - min(pr.score))::numeric(3, 1) as spread
    from period_reviews pr
    group by pr.album_id, pr.title, pr.artist, pr.year, pr.cover_url
  ),
  best_row as (
    select *
    from album_agg aa
    order by aa.avg_score desc, aa.rating_count desc, aa.title asc, aa.album_id asc
    limit 1
  ),
  worst_row as (
    select *
    from album_agg aa
    where not exists (
      select 1 from best_row br where br.album_id = aa.album_id
    )
    order by aa.avg_score asc, aa.rating_count desc, aa.title asc, aa.album_id asc
    limit 1
  ),
  dist_rows as (
    select
      pr.score::double precision as score,
      count(*)::int as count
    from period_reviews pr
    group by pr.score
    order by pr.score asc
  ),
  genre_rows as (
    select
      g.id as genre_id,
      g.slug,
      g.name,
      count(distinct pr.album_id)::int as album_count,
      avg(pr.score::double precision) as avg_score
    from period_reviews pr
    join public.album_genres ag
      on ag.album_id = pr.album_id
    join public.genres g
      on g.id = ag.genre_id
    group by g.id, g.slug, g.name
    order by count(distinct pr.album_id) desc, avg(pr.score::double precision) desc, g.name asc
    limit 5
  ),
  top_member as (
    select
      pr.user_id,
      pr.username,
      pr.display_name,
      pr.avatar_url,
      pr.avatar_color,
      count(*)::int as review_count,
      avg(pr.score::double precision) as avg_score
    from period_reviews pr
    group by pr.user_id, pr.username, pr.display_name, pr.avatar_url, pr.avatar_color
    order by count(*) desc, avg(pr.score::double precision) desc, pr.username asc, pr.user_id asc
    limit 1
  ),
  closed_rounds as (
    select
      rnd.id as round_id,
      rnd.number,
      rnd.album_id,
      a.title,
      a.artist,
      a.cover_url,
      p_pick.display_name as picker_display_name,
      rnd.closes_at,
      avg(r.score::double precision) as average_score,
      count(r.id)::int as rating_count
    from ctx
    join public.rounds rnd
      on rnd.group_id = ctx.group_id
    join public.albums a
      on a.id = rnd.album_id
    left join public.profiles p_pick
      on p_pick.id = rnd.picker_id
    left join visible_members vm on true
    left join public.reviews r
      on r.album_id = rnd.album_id
      and r.user_id = vm.user_id
    where rnd.album_id is not null
      and rnd.closes_at is not null
      and rnd.closes_at <= ctx.effective_ref
      and (ctx.period_start is null or rnd.closes_at >= ctx.period_start)
      and (ctx.period_end is null or rnd.closes_at < ctx.period_end)
    group by rnd.id, rnd.number, rnd.album_id, a.title, a.artist, a.cover_url, p_pick.display_name, rnd.closes_at
    order by rnd.number desc
  ),
  polemica_pick as (
    select aa.*
    from album_agg aa
    where aa.rating_count >= 3
      and aa.stddev > 0
    order by aa.stddev desc, aa.spread desc, aa.rating_count desc, aa.title asc, aa.album_id asc
    limit 1
  ),
  polemica_full as (
    select
      pp.album_id,
      pp.title as album_title,
      pp.artist as album_artist,
      pp.year as album_year,
      pp.cover_url as album_cover_url,
      pp.rating_count,
      pp.stddev,
      pp.avg_score as mean_score,
      pp.min_score,
      pp.max_score,
      pp.spread,
      low_r.user_id as min_user_id,
      low_r.username as min_username,
      low_r.display_name as min_display_name,
      high_r.user_id as max_user_id,
      high_r.username as max_username,
      high_r.display_name as max_display_name
    from polemica_pick pp
    join lateral (
      select pr.user_id, pr.username, pr.display_name
      from period_reviews pr
      where pr.album_id = pp.album_id
        and pr.score = pp.min_score
      order by pr.created_at asc, pr.username asc
      limit 1
    ) low_r on true
    join lateral (
      select pr.user_id, pr.username, pr.display_name
      from period_reviews pr
      where pr.album_id = pp.album_id
        and pr.score = pp.max_score
      order by pr.created_at asc, pr.username asc
      limit 1
    ) high_r on true
  )
  select
    ctx.normalized_period,
    ctx.period_start,
    ctx.period_end,
    s.review_count,
    s.average_score,
    (
      select pg_catalog.jsonb_build_object(
        'album_id', br.album_id,
        'title', br.title,
        'artist', br.artist,
        'year', br.year,
        'cover_url', br.cover_url,
        'score', br.avg_score,
        'rating_count', br.rating_count
      )
      from best_row br
    ) as best_album,
    (
      select pg_catalog.jsonb_build_object(
        'album_id', wr.album_id,
        'title', wr.title,
        'artist', wr.artist,
        'year', wr.year,
        'cover_url', wr.cover_url,
        'score', wr.avg_score,
        'rating_count', wr.rating_count
      )
      from worst_row wr
    ) as worst_album,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('score', dr.score, 'count', dr.count)
          order by dr.score asc
        )
        from dist_rows dr
      ),
      '[]'::jsonb
    ) as score_distribution,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'genre_id', gr.genre_id,
            'slug', gr.slug,
            'name', gr.name,
            'album_count', gr.album_count,
            'avg_score', gr.avg_score
          )
          order by gr.album_count desc, gr.avg_score desc, gr.name asc
        )
        from genre_rows gr
      ),
      '[]'::jsonb
    ) as top_genres,
    (
      select pg_catalog.jsonb_build_object(
        'user_id', tm.user_id,
        'username', tm.username,
        'display_name', tm.display_name,
        'avatar_url', tm.avatar_url,
        'avatar_color', tm.avatar_color,
        'review_count', tm.review_count,
        'avg_score', tm.avg_score
      )
      from top_member tm
    ) as most_active_member,
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'round_id', cr.round_id,
            'number', cr.number,
            'album_id', cr.album_id,
            'title', cr.title,
            'artist', cr.artist,
            'cover_url', cr.cover_url,
            'picker_display_name', cr.picker_display_name,
            'closes_at', cr.closes_at,
            'average_score', cr.average_score,
            'rating_count', cr.rating_count
          )
          order by cr.number desc
        )
        from closed_rounds cr
      ),
      '[]'::jsonb
    ) as round_results,
    (
      select pg_catalog.jsonb_build_object(
        'album_id', pf.album_id,
        'album_title', pf.album_title,
        'album_artist', pf.album_artist,
        'album_year', pf.album_year,
        'album_cover_url', pf.album_cover_url,
        'rating_count', pf.rating_count,
        'stddev', pf.stddev,
        'mean_score', pf.mean_score,
        'min_score', pf.min_score,
        'max_score', pf.max_score,
        'spread', pf.spread,
        'min_user_id', pf.min_user_id,
        'min_username', pf.min_username,
        'min_display_name', pf.min_display_name,
        'max_user_id', pf.max_user_id,
        'max_username', pf.max_username,
        'max_display_name', pf.max_display_name
      )
      from polemica_full pf
    ) as polemica
  from ctx
  cross join summary s;
$$;

create or replace function public.match_recommendations(result_limit int default 10)
returns table (
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  recommender_id uuid,
  recommender_username text,
  recommender_display_name text,
  recommender_avatar_url text,
  recommender_avatar_color text,
  recommender_score numeric(3, 1),
  match_score double precision,
  common_count int,
  rank_score double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      (select auth.uid()) as viewer_id,
      least(greatest(coalesce(result_limit, 10), 1), 50) as lim
  ),
  viewer_reviews as materialized (
    select r.album_id, r.score::double precision as score
    from public.reviews r
    cross join params pr
    where pr.viewer_id is not null
      and r.user_id = pr.viewer_id
  ),
  viewer_queue as (
    select lq.album_id
    from public.listen_queue lq
    cross join params pr
    where pr.viewer_id is not null
      and lq.user_id = pr.viewer_id
  ),
  candidate_peers as materialized (
    select
      r.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      p.avatar_color
    from public.reviews r
    join viewer_reviews vr
      on vr.album_id = r.album_id
    join public.profiles p
      on p.id = r.user_id
    cross join params pr
    where pr.viewer_id is not null
      and r.user_id <> pr.viewer_id
      and p.username is not null
    group by r.user_id, p.username, p.display_name, p.avatar_url, p.avatar_color
    having count(*) >= 3
  ),
  relevant_reviews as materialized (
    select
      r.user_id,
      r.album_id,
      r.score,
      r.score::double precision as score_f
    from public.reviews r
    cross join params pr
    where pr.viewer_id is not null
      and (
        r.user_id = pr.viewer_id
        or r.user_id in (select cp.user_id from candidate_peers cp)
      )
  ),
  user_means as materialized (
    select
      rr.user_id,
      count(*)::int as review_count,
      (coalesce(sum(rr.score_f), 0.0) + 21.0) / (count(*)::double precision + 3.0) as mu
    from relevant_reviews rr
    group by rr.user_id
  ),
  viewer_mean as (
    select um.review_count, um.mu
    from user_means um
    cross join params pr
    where um.user_id = pr.viewer_id
  ),
  rating_similarity as (
    select
      rr_p.user_id as peer_id,
      count(*)::int as common_count,
      avg(
        0.75 * pg_catalog.abs((vr.score - vm.mu) - (rr_p.score_f - pm.mu))
        + 0.25 * pg_catalog.abs(vr.score - rr_p.score_f)
      ) as mean_d
    from viewer_reviews vr
    cross join viewer_mean vm
    join relevant_reviews rr_p
      on rr_p.album_id = vr.album_id
    join candidate_peers cp
      on cp.user_id = rr_p.user_id
    join user_means pm
      on pm.user_id = rr_p.user_id
    group by rr_p.user_id
    having count(*) >= 3
  ),
  user_genres as materialized (
    select
      rr.user_id,
      ag.genre_id,
      sum((rr.score_f - um.mu) * ag.weight::double precision) as affinity
    from relevant_reviews rr
    join user_means um
      on um.user_id = rr.user_id
    join public.album_genres ag
      on ag.album_id = rr.album_id
    group by rr.user_id, ag.genre_id
  ),
  genre_norms as (
    select
      ug.user_id,
      pg_catalog.sqrt(coalesce(sum(ug.affinity * ug.affinity), 0.0)) as norm
    from user_genres ug
    group by ug.user_id
  ),
  viewer_genres as (
    select ug.genre_id, ug.affinity
    from user_genres ug
    cross join params pr
    where ug.user_id = pr.viewer_id
  ),
  viewer_norm as (
    select gn.norm
    from genre_norms gn
    cross join params pr
    where gn.user_id = pr.viewer_id
  ),
  genre_dots as (
    select
      ug.user_id as peer_id,
      sum(vg.affinity * ug.affinity) as dot_uv
    from viewer_genres vg
    join user_genres ug
      on ug.genre_id = vg.genre_id
    join candidate_peers cp
      on cp.user_id = ug.user_id
    group by ug.user_id
  ),
  peer_matches as (
    select
      cp.user_id,
      cp.username,
      cp.display_name,
      cp.avatar_url,
      cp.avatar_color,
      rs.common_count,
      (
        (rs.common_count::double precision / (rs.common_count::double precision + 5.0))
        * (100.0 * greatest(0.0, 1.0 - rs.mean_d / 4.0))
        + (5.0 / (rs.common_count::double precision + 5.0)) * 50.0
      ) as s,
      case
        when vm.review_count >= 3
          and pm.review_count >= 3
          and coalesce(vn.norm, 0.0) > 0.0
          and coalesce(pn.norm, 0.0) > 0.0
        then 50.0 * (
          greatest(-1.0, least(1.0, coalesce(gd.dot_uv, 0.0) / (vn.norm * pn.norm))) + 1.0
        )
        else null::double precision
      end as s_genero
    from candidate_peers cp
    join rating_similarity rs
      on rs.peer_id = cp.user_id
    join user_means pm
      on pm.user_id = cp.user_id
    cross join viewer_mean vm
    left join viewer_norm vn on true
    left join genre_norms pn
      on pn.user_id = cp.user_id
    left join genre_dots gd
      on gd.peer_id = cp.user_id
  ),
  matched_peers as (
    select
      pm.user_id,
      pm.username,
      pm.display_name,
      pm.avatar_url,
      pm.avatar_color,
      pm.common_count,
      case
        when pm.s_genero is not null then 0.7 * pm.s + 0.3 * pm.s_genero
        else pm.s
      end as final_match
    from peer_matches pm
    where (
      case
        when pm.s_genero is not null then 0.7 * pm.s + 0.3 * pm.s_genero
        else pm.s
      end
    ) >= 70.0
  ),
  best_per_album as (
    select distinct on (rr.album_id)
      rr.album_id,
      mp.user_id as recommender_id,
      mp.username as recommender_username,
      mp.display_name as recommender_display_name,
      mp.avatar_url as recommender_avatar_url,
      mp.avatar_color as recommender_avatar_color,
      rr.score as recommender_score,
      mp.final_match as match_score,
      mp.common_count,
      (mp.final_match * rr.score_f) as rank_score
    from matched_peers mp
    join relevant_reviews rr
      on rr.user_id = mp.user_id
    where rr.score >= 8.5
      and not exists (
        select 1 from viewer_reviews vr where vr.album_id = rr.album_id
      )
      and not exists (
        select 1 from viewer_queue vq where vq.album_id = rr.album_id
      )
    order by
      rr.album_id,
      (mp.final_match * rr.score_f) desc,
      mp.final_match desc,
      rr.score desc,
      mp.username asc,
      mp.user_id asc
  )
  select
    b.album_id,
    a.title as album_title,
    a.artist as album_artist,
    coalesce(a.original_year, a.year) as album_year,
    a.cover_url as album_cover_url,
    b.recommender_id,
    b.recommender_username,
    b.recommender_display_name,
    b.recommender_avatar_url,
    b.recommender_avatar_color,
    b.recommender_score,
    b.match_score,
    b.common_count,
    b.rank_score
  from best_per_album b
  join public.albums a
    on a.id = b.album_id
  order by
    b.rank_score desc,
    b.match_score desc,
    b.recommender_score desc,
    a.title asc,
    b.album_id asc
  limit (select lim from params);
$$;

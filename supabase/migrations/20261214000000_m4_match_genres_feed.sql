-- M4: match algorithm, genre profiles, group match ranking, album group comparison,
-- and tabbed home feed. All functions are SECURITY INVOKER + STABLE + search_path = ''
-- so public.reviews RLS (including review_visible_to) and group_members RLS apply
-- for the calling authenticated reader.
-- See docs/ROADMAP.md sections 6 and 7.

-- 1. Supporting indexes for match joins, group comparison, and cursor-paginated feed.

create index if not exists reviews_album_id_user_id_idx
  on public.reviews (album_id, user_id);

create index if not exists reviews_created_at_id_desc_idx
  on public.reviews (created_at desc, id desc);

-- 2. Smoothed mean: (sum + 3 * 7.0) / (n + 3).

create or replace function public.smoothed_mean(target_user_id uuid)
returns double precision
language sql
stable
security invoker
set search_path = ''
as $$
  select
    case
      when target_user_id is null then null::double precision
      else (
        coalesce(sum(r.score::double precision), 0.0) + 21.0
      ) / (count(r.id)::double precision + 3.0)
    end
  from public.reviews r
  where r.user_id = target_user_id;
$$;

comment on function public.smoothed_mean(uuid) is
  'Bayesian-smoothed user rating mean: (sum(score) + 3 * 7.0) / (n + 3), respecting review_visible_to().';

revoke all on function public.smoothed_mean(uuid) from public, anon;
grant execute on function public.smoothed_mean(uuid) to authenticated;

-- 3. Per-user genre taste profile: sum((score - mu_tilde) * album_genres.weight).

create or replace function public.genre_profile(target_user_id uuid)
returns table (
  genre_id uuid,
  slug text,
  name text,
  source text,
  affinity double precision,
  album_count int,
  avg_score double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  with user_mean as (
    select public.smoothed_mean(target_user_id) as mu
  )
  select
    g.id as genre_id,
    g.slug,
    g.name,
    g.source,
    sum((r.score::double precision - um.mu) * ag.weight::double precision) as affinity,
    count(distinct r.album_id)::int as album_count,
    avg(r.score::double precision) as avg_score
  from public.reviews r
  cross join user_mean um
  join public.album_genres ag
    on ag.album_id = r.album_id
  join public.genres g
    on g.id = ag.genre_id
  where r.user_id = target_user_id
    and um.mu is not null
  group by g.id, g.slug, g.name, g.source
  order by affinity desc, album_count desc, g.name asc;
$$;

comment on function public.genre_profile(uuid) is
  'Weighted genre taste profile per user: sum((score - smoothed_mean) * weight), respecting review_visible_to().';

revoke all on function public.genre_profile(uuid) from public, anon;
grant execute on function public.genre_profile(uuid) to authenticated;

-- 4. Pairwise match calculation (ROADMAP section 7).
-- When common_count >= 3 and s_genero is null (e.g. albums have no genres or a user's genre
-- vector is zero), final_match falls back to S alone so rating similarity still produces a match.

create or replace function public.match_between(u uuid, v uuid)
returns table (
  common_count int,
  s_notas double precision,
  s double precision,
  s_genero double precision,
  final_match double precision,
  confidence text,
  mean_abs_diff double precision,
  genre_affinity_only boolean
)
language sql
stable
security invoker
set search_path = ''
as $$
  with user_stats as (
    select
      public.smoothed_mean(u) as mu_u,
      public.smoothed_mean(v) as mu_v,
      (select count(*)::int from public.reviews r where r.user_id = u) as count_u,
      (select count(*)::int from public.reviews r where r.user_id = v) as count_v
  ),
  common_albums as (
    select
      ru.album_id,
      (
        0.75 * pg_catalog.abs(
          (ru.score::double precision - us.mu_u) - (rv.score::double precision - us.mu_v)
        )
        + 0.25 * pg_catalog.abs(ru.score::double precision - rv.score::double precision)
      ) as d,
      pg_catalog.abs(ru.score::double precision - rv.score::double precision) as abs_diff
    from public.reviews ru
    join public.reviews rv
      on rv.album_id = ru.album_id
      and rv.user_id = v
    cross join user_stats us
    where ru.user_id = u
  ),
  rating_agg as (
    select
      count(*)::int as n,
      avg(ca.d) as mean_d,
      avg(ca.abs_diff) as mean_abs_diff
    from common_albums ca
  ),
  rating_scores as (
    select
      ra.n as common_count,
      ra.mean_abs_diff,
      case
        when ra.n > 0 then 100.0 * greatest(0.0, 1.0 - ra.mean_d / 4.0)
        else null::double precision
      end as s_notas
    from rating_agg ra
  ),
  shrunk_scores as (
    select
      rs.common_count,
      rs.mean_abs_diff,
      rs.s_notas,
      case
        when rs.common_count > 0 then
          (rs.common_count::double precision / (rs.common_count::double precision + 5.0)) * rs.s_notas
          + (5.0 / (rs.common_count::double precision + 5.0)) * 50.0
        else null::double precision
      end as s
    from rating_scores rs
  ),
  gp_u as (
    select gp.genre_id, gp.affinity
    from public.genre_profile(u) gp
  ),
  gp_v as (
    select gp.genre_id, gp.affinity
    from public.genre_profile(v) gp
  ),
  genre_norms as (
    select
      pg_catalog.sqrt(coalesce((select sum(a.affinity * a.affinity) from gp_u a), 0.0)) as norm_u,
      pg_catalog.sqrt(coalesce((select sum(b.affinity * b.affinity) from gp_v b), 0.0)) as norm_v,
      coalesce(
        (
          select sum(a.affinity * b.affinity)
          from gp_u a
          join gp_v b on b.genre_id = a.genre_id
        ),
        0.0
      ) as dot_uv
  ),
  genre_score as (
    select
      case
        when us.count_u >= 3
          and us.count_v >= 3
          and gn.norm_u > 0.0
          and gn.norm_v > 0.0
        then 50.0 * (
          greatest(-1.0, least(1.0, gn.dot_uv / (gn.norm_u * gn.norm_v))) + 1.0
        )
        else null::double precision
      end as s_genero
    from user_stats us
    cross join genre_norms gn
  )
  select
    ss.common_count,
    ss.s_notas,
    ss.s,
    gs.s_genero,
    case
      when ss.common_count >= 3 then
        -- If s_genero is null (missing genre tags or zero vector), use S alone.
        case
          when gs.s_genero is not null then 0.7 * ss.s + 0.3 * gs.s_genero
          else ss.s
        end
      else null::double precision
    end as final_match,
    case
      when ss.common_count >= 10 then 'solido'::text
      when ss.common_count >= 5 then 'confiavel'::text
      when ss.common_count >= 3 then 'preliminar'::text
      else null::text
    end as confidence,
    ss.mean_abs_diff,
    (ss.common_count < 3 and gs.s_genero is not null) as genre_affinity_only
  from shrunk_scores ss
  cross join genre_score gs;
$$;

comment on function public.match_between(uuid, uuid) is
  'Computes taste match between two users using centered rating distance + shrinkage (70%) and genre cosine affinity (30%), respecting review_visible_to().';

revoke all on function public.match_between(uuid, uuid) from public, anon;
grant execute on function public.match_between(uuid, uuid) to authenticated;

-- 5. Match breakdown lists for /match/[username] (agreements, clashes, common/divergent genres).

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
      a.year,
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

comment on function public.match_details(uuid, uuid) is
  'Returns top 5 agreements, clashes, common positive genres, and divergent genres between two users (respecting review_visible_to).';

revoke all on function public.match_details(uuid, uuid) from public, anon;
grant execute on function public.match_details(uuid, uuid) to authenticated;

-- 6. Group match ranking: all member pairs with a final match, ranked (members only via RLS).

create or replace function public.group_match_ranking(target_group_id uuid)
returns table (
  user_a_id uuid,
  user_a_username text,
  user_a_display_name text,
  user_a_avatar_url text,
  user_a_avatar_color text,
  user_b_id uuid,
  user_b_username text,
  user_b_display_name text,
  user_b_avatar_url text,
  user_b_avatar_color text,
  common_count int,
  final_match double precision,
  confidence text,
  mean_abs_diff double precision
)
language sql
stable
security invoker
set search_path = ''
as $$
  with members as (
    select
      gm.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      p.avatar_color
    from public.group_members gm
    join public.profiles p
      on p.id = gm.user_id
    where gm.group_id = target_group_id
      and p.username is not null
  )
  select
    m1.user_id as user_a_id,
    m1.username as user_a_username,
    m1.display_name as user_a_display_name,
    m1.avatar_url as user_a_avatar_url,
    m1.avatar_color as user_a_avatar_color,
    m2.user_id as user_b_id,
    m2.username as user_b_username,
    m2.display_name as user_b_display_name,
    m2.avatar_url as user_b_avatar_url,
    m2.avatar_color as user_b_avatar_color,
    mb.common_count,
    mb.final_match,
    mb.confidence,
    mb.mean_abs_diff
  from members m1
  join members m2
    on m1.user_id < m2.user_id
  cross join lateral public.match_between(m1.user_id, m2.user_id) mb
  where mb.final_match is not null
  order by mb.final_match desc, mb.common_count desc, m1.display_name asc, m2.display_name asc;
$$;

comment on function public.group_match_ranking(uuid) is
  'Ranked member pairs with a final match inside a group. Enforces group membership and review_visible_to() via SECURITY INVOKER.';

revoke all on function public.group_match_ranking(uuid) from public, anon;
grant execute on function public.group_match_ranking(uuid) to authenticated;

-- 7. Album comparison within a group (members only via RLS; respects review_visible_to).

create or replace function public.album_group_comparison(
  target_album_id uuid,
  target_group_id uuid
)
returns table (
  review_id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  avatar_color text,
  score numeric(3, 1),
  body text,
  favorite_track_title text,
  tags text[],
  created_at timestamptz,
  group_mean double precision,
  group_stddev double precision,
  rating_count int,
  member_count int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with visible_group_members as (
    select gm.user_id
    from public.group_members gm
    where gm.group_id = target_group_id
  ),
  member_total as (
    select count(*)::int as total
    from visible_group_members
  )
  select
    r.id as review_id,
    r.user_id,
    p.username::text as username,
    p.display_name,
    p.avatar_url,
    p.avatar_color,
    r.score,
    r.body,
    t.title as favorite_track_title,
    coalesce(
      (
        select pg_catalog.array_agg(rt.tag order by rt.tag)
        from public.review_tags rt
        where rt.review_id = r.id
      ),
      '{}'::text[]
    ) as tags,
    r.created_at,
    avg(r.score::double precision) over () as group_mean,
    stddev_pop(r.score::double precision) over () as group_stddev,
    (count(*) over ())::int as rating_count,
    mt.total as member_count
  from visible_group_members vgm
  cross join member_total mt
  join public.reviews r
    on r.user_id = vgm.user_id
    and r.album_id = target_album_id
  join public.profiles p
    on p.id = r.user_id
  left join public.tracks t
    on t.id = r.favorite_track_id
  where p.username is not null
  order by r.score desc, r.created_at asc;
$$;

comment on function public.album_group_comparison(uuid, uuid) is
  'Returns visible member scores, mean, population std dev, and count for an album in a group. Members only via SECURITY INVOKER.';

revoke all on function public.album_group_comparison(uuid, uuid) from public, anon;
grant execute on function public.album_group_comparison(uuid, uuid) to authenticated;

-- 8. Tabbed home feed with cursor pagination (Tudo / Grupos / Seguindo), zero N+1,
-- SECURITY INVOKER so reviews RLS (review_visible_to) and group RLS apply.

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
    a.year as album_year,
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

comment on function public.home_feed(text, int, timestamptz, uuid) is
  'Cursor-paginated home feed for Tudo, Grupos, and Seguindo tabs. Respects review_visible_to() and group membership via SECURITY INVOKER.';

revoke all on function public.home_feed(text, int, timestamptz, uuid) from public, anon;
grant execute on function public.home_feed(text, int, timestamptz, uuid) to authenticated;

-- M7 optimization: rewrite match_recommendations() using materialized visible_reviews
-- and single-pass set-based match computation (100% mathematically equivalent to match_between)
-- so Home page loads don't trigger repeated per-peer review_visible_to() scans under concurrency.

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
  -- Pre-filter to users sharing >= 3 visible albums with viewer (required for final_match).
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
  -- Materialize visible reviews for viewer + candidate peers once (RLS applies here).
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
    a.year as album_year,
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

comment on function public.match_recommendations(int) is
  'SECURITY INVOKER. Single-pass set-based match recommendations (match >= 70, score >= 8.5, unreviewed & unqueued, best recommender per album). Respects review_visible_to() via RLS.';

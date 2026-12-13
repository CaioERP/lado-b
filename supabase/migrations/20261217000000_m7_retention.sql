-- M7: match recommendations, listen_queue recommended_by RLS fix,
-- group season awards (calendar quarters in America/Sao_Paulo),
-- personal & group retrospectives (America/Sao_Paulo period bounds),
-- and Monday weekly_retro notifications via pg_cron.
-- See docs/ROADMAP.md sections 2, 6, 7, and M7.

-- =============================================================================
-- 1. Fix listen_queue INSERT policy: recommended_by must be a visible >= 8.0 reviewer
-- =============================================================================

drop policy if exists "Users can add to own listen queue" on public.listen_queue;

create policy "Users can add to own listen queue"
  on public.listen_queue
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (
      recommended_by is null
      or (
        recommended_by <> (select auth.uid())
        and exists (
          select 1
          from public.reviews r
          where r.user_id = listen_queue.recommended_by
            and r.album_id = listen_queue.album_id
            and r.score >= 8.0
            and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
        )
      )
    )
  );

-- =============================================================================
-- 2. Recommendations by match (SECURITY INVOKER — blind-safe via reviews RLS)
-- =============================================================================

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
  viewer_reviews as (
    select r.album_id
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
  candidate_peers as (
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
  matched_peers as (
    select
      cp.user_id,
      cp.username,
      cp.display_name,
      cp.avatar_url,
      cp.avatar_color,
      mb.final_match,
      mb.common_count
    from candidate_peers cp
    cross join params pr
    cross join lateral public.match_between(pr.viewer_id, cp.user_id) mb
    where mb.final_match is not null
      and mb.final_match >= 70.0
  ),
  best_per_album as (
    select distinct on (r.album_id)
      r.album_id,
      mp.user_id as recommender_id,
      mp.username as recommender_username,
      mp.display_name as recommender_display_name,
      mp.avatar_url as recommender_avatar_url,
      mp.avatar_color as recommender_avatar_color,
      r.score as recommender_score,
      mp.final_match as match_score,
      mp.common_count,
      (mp.final_match * r.score::double precision) as rank_score
    from matched_peers mp
    join public.reviews r
      on r.user_id = mp.user_id
    where r.score >= 8.5
      and not exists (
        select 1 from viewer_reviews vr where vr.album_id = r.album_id
      )
      and not exists (
        select 1 from viewer_queue vq where vq.album_id = r.album_id
      )
    order by
      r.album_id,
      (mp.final_match * r.score::double precision) desc,
      mp.final_match desc,
      r.score desc,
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
  'SECURITY INVOKER. Returns unreviewed, unqueued albums rated >= 8.5 by users with final_match >= 70, ranked by match * score (best recommender per album). Respects review_visible_to() via RLS.';

revoke all on function public.match_recommendations(int) from public, anon;
grant execute on function public.match_recommendations(int) to authenticated;

-- =============================================================================
-- 3. Group season awards (calendar quarters, SECURITY INVOKER, members only)
-- =============================================================================

create or replace function public.group_season_awards(
  target_group_id uuid,
  season_start timestamptz,
  season_end timestamptz
)
returns table (
  award_key text,
  winner_user_id uuid,
  winner_username text,
  winner_display_name text,
  winner_avatar_url text,
  winner_avatar_color text,
  metric_value double precision,
  sample_count int
)
language sql
stable
security invoker
set search_path = ''
as $$
  with valid_window as (
    select
      target_group_id as group_id,
      season_start as s_start,
      season_end as s_end
    where target_group_id is not null
      and season_start is not null
      and season_end is not null
      and season_end > season_start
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
    from valid_window vw
    join public.group_members gm
      on gm.group_id = vw.group_id
    join public.profiles p
      on p.id = gm.user_id
    where p.username is not null
  ),
  group_album_pool as (
    select ga.album_id
    from valid_window vw
    join public.group_albums ga
      on ga.group_id = vw.group_id
    union
    select rnd.album_id
    from valid_window vw
    join public.rounds rnd
      on rnd.group_id = vw.group_id
    where rnd.album_id is not null
  ),
  season_reviews as (
    select
      r.id as review_id,
      r.user_id,
      r.album_id,
      r.score::double precision as score,
      r.created_at,
      vm.username,
      vm.display_name,
      vm.avatar_url,
      vm.avatar_color
    from valid_window vw
    join group_album_pool gap on true
    join public.reviews r
      on r.album_id = gap.album_id
    join visible_members vm
      on vm.user_id = r.user_id
    where r.created_at >= vw.s_start
      and r.created_at < vw.s_end
  ),
  member_review_stats as (
    select
      sr.user_id,
      sr.username,
      sr.display_name,
      sr.avatar_url,
      sr.avatar_color,
      count(*)::int as review_count,
      avg(sr.score) as avg_score
    from season_reviews sr
    group by sr.user_id, sr.username, sr.display_name, sr.avatar_url, sr.avatar_color
    having count(*) >= 3
  ),
  award_mao_aberta as (
    select
      1 as sort_order,
      'mao_aberta'::text as award_key,
      mrs.user_id as winner_user_id,
      mrs.username as winner_username,
      mrs.display_name as winner_display_name,
      mrs.avatar_url as winner_avatar_url,
      mrs.avatar_color as winner_avatar_color,
      mrs.avg_score as metric_value,
      mrs.review_count as sample_count
    from member_review_stats mrs
    order by mrs.avg_score desc, mrs.review_count desc, mrs.username asc, mrs.user_id asc
    limit 1
  ),
  award_ouvido_exigente as (
    select
      2 as sort_order,
      'ouvido_exigente'::text as award_key,
      mrs.user_id as winner_user_id,
      mrs.username as winner_username,
      mrs.display_name as winner_display_name,
      mrs.avatar_url as winner_avatar_url,
      mrs.avatar_color as winner_avatar_color,
      mrs.avg_score as metric_value,
      mrs.review_count as sample_count
    from member_review_stats mrs
    order by mrs.avg_score asc, mrs.review_count desc, mrs.username asc, mrs.user_id asc
    limit 1
  ),
  shared_album_means as (
    select
      sr.album_id,
      avg(sr.score) as album_mean
    from season_reviews sr
    group by sr.album_id
    having count(*) >= 2
  ),
  do_contra_candidates as (
    select
      sr.user_id,
      sr.username,
      sr.display_name,
      sr.avatar_url,
      sr.avatar_color,
      avg(pg_catalog.abs(sr.score - sam.album_mean)) as mean_distance,
      count(*)::int as shared_count
    from season_reviews sr
    join shared_album_means sam
      on sam.album_id = sr.album_id
    group by sr.user_id, sr.username, sr.display_name, sr.avatar_url, sr.avatar_color
    having count(*) >= 3
      and avg(pg_catalog.abs(sr.score - sam.album_mean)) > 0
  ),
  award_do_contra as (
    select
      3 as sort_order,
      'do_contra'::text as award_key,
      dc.user_id as winner_user_id,
      dc.username as winner_username,
      dc.display_name as winner_display_name,
      dc.avatar_url as winner_avatar_url,
      dc.avatar_color as winner_avatar_color,
      dc.mean_distance as metric_value,
      dc.shared_count as sample_count
    from do_contra_candidates dc
    order by dc.mean_distance desc, dc.shared_count desc, dc.username asc, dc.user_id asc
    limit 1
  ),
  season_rounds as (
    select
      rnd.id as round_id,
      rnd.album_id,
      rnd.picker_id,
      rnd.opens_at
    from valid_window vw
    join public.rounds rnd
      on rnd.group_id = vw.group_id
    where rnd.album_id is not null
      and rnd.opens_at is not null
      and rnd.opens_at >= vw.s_start
      and rnd.opens_at < vw.s_end
  ),
  punctual_candidates as (
    select
      vm.user_id,
      vm.username,
      vm.display_name,
      vm.avatar_url,
      vm.avatar_color,
      avg(extract(epoch from (r.created_at - srnd.opens_at)) / 3600.0) as avg_hours,
      count(distinct srnd.round_id)::int as rounds_count
    from season_rounds srnd
    join public.reviews r
      on r.album_id = srnd.album_id
    join visible_members vm
      on vm.user_id = r.user_id
    where r.created_at >= srnd.opens_at
    group by vm.user_id, vm.username, vm.display_name, vm.avatar_url, vm.avatar_color
    having count(distinct srnd.round_id) >= 2
  ),
  award_mais_pontual as (
    select
      4 as sort_order,
      'mais_pontual'::text as award_key,
      pc.user_id as winner_user_id,
      pc.username as winner_username,
      pc.display_name as winner_display_name,
      pc.avatar_url as winner_avatar_url,
      pc.avatar_color as winner_avatar_color,
      pc.avg_hours as metric_value,
      pc.rounds_count as sample_count
    from punctual_candidates pc
    order by pc.avg_hours asc, pc.rounds_count desc, pc.username asc, pc.user_id asc
    limit 1
  ),
  prophet_round_averages as (
    select
      srnd.round_id,
      srnd.picker_id,
      avg(r.score::double precision) as round_avg,
      count(*)::int as rating_count
    from season_rounds srnd
    join public.reviews r
      on r.album_id = srnd.album_id
    join visible_members vm_rater
      on vm_rater.user_id = r.user_id
    where srnd.picker_id is not null
    group by srnd.round_id, srnd.picker_id
    having count(*) >= 3
  ),
  prophet_candidates as (
    select
      vm.user_id,
      vm.username,
      vm.display_name,
      vm.avatar_url,
      vm.avatar_color,
      avg(pra.round_avg) as avg_round_score,
      count(*)::int as picked_rounds,
      sum(pra.rating_count)::int as total_ratings
    from prophet_round_averages pra
    join visible_members vm
      on vm.user_id = pra.picker_id
    group by vm.user_id, vm.username, vm.display_name, vm.avatar_url, vm.avatar_color
  ),
  award_profeta as (
    select
      5 as sort_order,
      'profeta'::text as award_key,
      pc.user_id as winner_user_id,
      pc.username as winner_username,
      pc.display_name as winner_display_name,
      pc.avatar_url as winner_avatar_url,
      pc.avatar_color as winner_avatar_color,
      pc.avg_round_score as metric_value,
      pc.picked_rounds as sample_count
    from prophet_candidates pc
    order by pc.avg_round_score desc, pc.picked_rounds desc, pc.total_ratings desc, pc.username asc, pc.user_id asc
    limit 1
  ),
  award_maratonista as (
    select
      6 as sort_order,
      'maratonista'::text as award_key,
      mrs.user_id as winner_user_id,
      mrs.username as winner_username,
      mrs.display_name as winner_display_name,
      mrs.avatar_url as winner_avatar_url,
      mrs.avatar_color as winner_avatar_color,
      mrs.review_count::double precision as metric_value,
      mrs.review_count as sample_count
    from member_review_stats mrs
    order by mrs.review_count desc, mrs.avg_score desc, mrs.username asc, mrs.user_id asc
    limit 1
  ),
  all_awards as (
    select * from award_mao_aberta
    union all
    select * from award_ouvido_exigente
    union all
    select * from award_do_contra
    union all
    select * from award_mais_pontual
    union all
    select * from award_profeta
    union all
    select * from award_maratonista
  )
  select
    aa.award_key,
    aa.winner_user_id,
    aa.winner_username,
    aa.winner_display_name,
    aa.winner_avatar_url,
    aa.winner_avatar_color,
    aa.metric_value,
    aa.sample_count
  from all_awards aa
  order by aa.sort_order asc;
$$;

comment on function public.group_season_awards(uuid, timestamptz, timestamptz) is
  'SECURITY INVOKER, members only. Computes up to 6 deterministic season awards (calendar quarters in America/Sao_Paulo) over visible reviews only: mao_aberta, ouvido_exigente, do_contra, mais_pontual, profeta, maratonista.';

revoke all on function public.group_season_awards(uuid, timestamptz, timestamptz) from public, anon;
grant execute on function public.group_season_awards(uuid, timestamptz, timestamptz) to authenticated;

-- =============================================================================
-- 4. Retrospective period bounds in America/Sao_Paulo
-- =============================================================================

create or replace function public.retrospective_period_bounds(
  period_key text default 'mes',
  ref_time timestamptz default pg_catalog.now()
)
returns table (
  normalized_period text,
  period_start timestamptz,
  period_end timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with ctx as (
    select
      case
        when lower(coalesce(period_key, 'mes')) in ('semana', 'mes', 'ano', 'tudo')
          then lower(period_key)
        else 'mes'
      end as pkey,
      (coalesce(ref_time, pg_catalog.now()) at time zone 'America/Sao_Paulo') as local_ts
  )
  select
    ctx.pkey as normalized_period,
    case ctx.pkey
      when 'semana' then (pg_catalog.date_trunc('day', ctx.local_ts) - interval '6 days') at time zone 'America/Sao_Paulo'
      when 'mes' then pg_catalog.date_trunc('month', ctx.local_ts) at time zone 'America/Sao_Paulo'
      when 'ano' then pg_catalog.date_trunc('year', ctx.local_ts) at time zone 'America/Sao_Paulo'
      else null::timestamptz
    end as period_start,
    case ctx.pkey
      when 'semana' then (pg_catalog.date_trunc('day', ctx.local_ts) + interval '1 day') at time zone 'America/Sao_Paulo'
      when 'mes' then (pg_catalog.date_trunc('month', ctx.local_ts) + interval '1 month') at time zone 'America/Sao_Paulo'
      when 'ano' then (pg_catalog.date_trunc('year', ctx.local_ts) + interval '1 year') at time zone 'America/Sao_Paulo'
      else null::timestamptz
    end as period_end
  from ctx;
$$;

comment on function public.retrospective_period_bounds(text, timestamptz) is
  'Computes [period_start, period_end) bounds in America/Sao_Paulo time for semana (last 7 calendar days), mes (current month), ano (current year), and tudo (unbounded).';

revoke all on function public.retrospective_period_bounds(text, timestamptz) from public, anon;
grant execute on function public.retrospective_period_bounds(text, timestamptz) to authenticated;

-- =============================================================================
-- 5. Personal retrospective (SECURITY INVOKER, blind-safe)
-- =============================================================================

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
      a.year,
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

comment on function public.personal_retrospective(text, timestamptz) is
  'SECURITY INVOKER. Personal retrospective for auth.uid() across semana|mes|ano|tudo using America/Sao_Paulo period bounds. Blind-safe via reviews RLS.';

revoke all on function public.personal_retrospective(text, timestamptz) from public, anon;
grant execute on function public.personal_retrospective(text, timestamptz) to authenticated;

-- =============================================================================
-- 6. Group retrospective (SECURITY INVOKER, members only, blind-safe)
-- =============================================================================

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
      a.year,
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

comment on function public.group_retrospective(uuid, text, timestamptz) is
  'SECURITY INVOKER, members only. Group retrospective across semana|mes|ano|tudo using America/Sao_Paulo period bounds. Blind-safe via reviews RLS.';

revoke all on function public.group_retrospective(uuid, text, timestamptz) from public, anon;
grant execute on function public.group_retrospective(uuid, text, timestamptz) to authenticated;

-- =============================================================================
-- 7. Weekly Monday retrospective notification + pg_cron job (09:00 SP = 12:00 UTC)
-- =============================================================================

alter table public.notifications
  drop constraint if exists notifications_kind_check;

alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      'round_opened',
      'your_turn_to_pick',
      'pick_deadline_soon',
      'round_closing_soon',
      'round_revealed',
      'new_follower',
      'reaction',
      'comment',
      'weekly_retro'
    )
  );

create or replace function public.send_weekly_retro_notifications(
  ref_time timestamptz default pg_catalog.now()
)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_local timestamp;
  v_this_monday timestamp;
  v_prev_monday timestamp;
  v_week_start timestamptz;
  v_week_end timestamptz;
  v_iso_week text;
  v_inserted int := 0;
begin
  v_local := coalesce(ref_time, pg_catalog.now()) at time zone 'America/Sao_Paulo';
  v_this_monday := pg_catalog.date_trunc('week', v_local);
  v_prev_monday := v_this_monday - interval '7 days';
  v_week_start := v_prev_monday at time zone 'America/Sao_Paulo';
  v_week_end := v_this_monday at time zone 'America/Sao_Paulo';
  v_iso_week := pg_catalog.to_char(v_prev_monday, 'IYYY-"W"IW');

  -- Blind-safe: payload carries ONLY the recipient's own review count and average score.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    r.user_id,
    'weekly_retro',
    pg_catalog.jsonb_build_object(
      'iso_week', v_iso_week,
      'review_count', count(*)::int,
      'average_score', round(avg(r.score)::numeric, 1)
    ),
    'weekly_retro:' || v_iso_week
  from public.reviews r
  join public.profiles p
    on p.id = r.user_id
  where p.username is not null
    and r.created_at >= v_week_start
    and r.created_at < v_week_end
  group by r.user_id
  having count(*) >= 1
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_inserted = row_count;
  return v_inserted;
end;
$$;

comment on function public.send_weekly_retro_notifications(timestamptz) is
  'Scheduler-only function (revoked from clients). Creates deduped weekly_retro notifications for every user with >= 1 review in the previous ISO week (America/Sao_Paulo). Payload carries only the recipient own stats.';

revoke all on function public.send_weekly_retro_notifications(timestamptz) from public, anon, authenticated;
grant execute on function public.send_weekly_retro_notifications(timestamptz) to service_role;

-- Every Monday at 09:00 America/Sao_Paulo (12:00 UTC).
select cron.schedule(
  'send_weekly_retro_notifications',
  '0 12 * * 1',
  'select public.send_weekly_retro_notifications();'
);

-- M8d: Admin usage stats and paginated user activity RPCs.
-- Strictly service_role-only SECURITY DEFINER functions; never executable by public, anon, or authenticated.
-- Never queries auth.users or returns user emails.

create or replace function public.admin_usage_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_cutoff_7d timestamptz := v_now - interval '7 days';
  v_cutoff_30d timestamptz := v_now - interval '30 days';
  v_current_week_start date := (pg_catalog.date_trunc('week', v_now at time zone 'UTC'))::date;
  v_result jsonb;
begin
  with
    user_activity as (
      select r.user_id, greatest(r.created_at, r.updated_at) as activity_at
      from public.reviews r
      union all
      select tr.user_id, greatest(tr.created_at, tr.updated_at) as activity_at
      from public.track_ratings tr
      union all
      select c.user_id, greatest(c.created_at, coalesce(c.edited_at, c.created_at)) as activity_at
      from public.comments c
      union all
      select rx.user_id, rx.created_at as activity_at
      from public.reactions rx
      union all
      select gm.user_id, gm.joined_at as activity_at
      from public.group_members gm
      union all
      select rnd.picker_id as user_id, rnd.opens_at as activity_at
      from public.rounds rnd
      where rnd.picker_id is not null
        and rnd.album_id is not null
        and rnd.opens_at is not null
      union all
      select df.user_id, df.created_at as activity_at
      from public.discovery_feedback df
    ),
    overview_stats as (
      select
        (select count(*)::int from public.profiles) as total_users,
        (select count(*)::int from public.profiles p where p.created_at >= v_cutoff_7d) as new_users_7d,
        (select count(*)::int from public.profiles p where p.created_at >= v_cutoff_30d) as new_users_30d,
        (select count(distinct ua.user_id)::int from user_activity ua where ua.activity_at >= v_cutoff_7d) as active_users_7d,
        (select count(distinct ua.user_id)::int from user_activity ua where ua.activity_at >= v_cutoff_30d) as active_users_30d
    ),
    reviewer_counts as (
      select r.user_id, count(*)::int as review_count
      from public.reviews r
      group by r.user_id
    ),
    funnel_stats as (
      select
        (select count(*)::int from public.profiles) as signed_up,
        (
          select count(*)::int
          from public.profiles p
          where p.username is not null
            and pg_catalog.btrim(p.username::text) <> ''
        ) as with_username,
        (select count(distinct gm.user_id)::int from public.group_members gm) as in_a_group,
        (select count(*)::int from reviewer_counts rc where rc.review_count >= 1) as rated_1_plus,
        (select count(*)::int from reviewer_counts rc where rc.review_count >= 5) as rated_5_plus
    ),
    active_groups_30d as (
      select gm.group_id
      from public.group_members gm
      where gm.joined_at >= v_cutoff_30d
      union
      select ga.group_id
      from public.group_albums ga
      where ga.added_at >= v_cutoff_30d
      union
      select rnd.group_id
      from public.rounds rnd
      where rnd.album_id is not null
        and rnd.opens_at is not null
        and rnd.opens_at >= v_cutoff_30d
      union
      select ga.group_id
      from public.reviews r
      join public.group_members gm
        on gm.user_id = r.user_id
      join public.group_albums ga
        on ga.group_id = gm.group_id
        and ga.album_id = r.album_id
      where greatest(r.created_at, r.updated_at) >= v_cutoff_30d
    ),
    group_stats as (
      select
        (select count(*)::int from public.groups) as total,
        coalesce(
          pg_catalog.round(
            (select count(*)::numeric from public.group_members)
            / nullif((select count(*)::numeric from public.groups), 0),
            1
          ),
          0::numeric
        ) as avg_members,
        (select count(distinct ag.group_id)::int from active_groups_30d ag) as active_30d,
        (select count(*)::int from public.groups g where g.rounds_enabled = true) as with_rounds_enabled,
        (select count(*)::int from public.group_invites) as invites_created,
        (select coalesce(sum(gi.uses), 0)::bigint from public.group_invites gi) as invites_accepted
    ),
    closed_round_participation as (
      select
        rnd.id,
        case
          when mc.member_count > 0 then
            (
              select count(distinct rev.user_id)::numeric
              from public.reviews rev
              join public.group_members gm
                on gm.group_id = rnd.group_id
                and gm.user_id = rev.user_id
              where rev.album_id = rnd.album_id
            ) * 100.0 / mc.member_count::numeric
          else null
        end as participation_pct
      from public.rounds rnd
      left join lateral (
        select count(*)::int as member_count
        from public.group_members gm
        where gm.group_id = rnd.group_id
      ) mc on true
      where rnd.album_id is not null
        and rnd.closes_at is not null
        and rnd.closes_at <= v_now
    ),
    round_stats as (
      select
        (
          select count(*)::int
          from public.rounds rnd
          where rnd.album_id is not null
            and rnd.opens_at is not null
            and rnd.closes_at is not null
            and rnd.opens_at <= v_now
            and v_now < rnd.closes_at
        ) as open_now,
        (
          select count(*)::int
          from public.rounds rnd
          where rnd.album_id is not null
            and rnd.closes_at is not null
            and rnd.closes_at <= v_now
        ) as closed,
        (
          select count(*)::int
          from public.rounds rnd
          where rnd.album_id is null
        ) as awaiting_pick,
        (
          select pg_catalog.round(avg(crp.participation_pct), 1)
          from closed_round_participation crp
        ) as avg_participation_pct
    ),
    review_stats as (
      select
        count(*)::int as total,
        count(*) filter (where r.created_at >= v_cutoff_7d)::int as last_7d,
        coalesce(
          pg_catalog.round(
            (count(*) filter (where r.created_at >= v_cutoff_30d))::numeric
            / nullif((select os.active_users_30d::numeric from overview_stats os), 0),
            1
          ),
          0::numeric
        ) as avg_per_active_user_30d,
        coalesce(
          pg_catalog.round(
            (
              count(*) filter (
                where r.body is not null and pg_catalog.btrim(r.body) <> ''
              )
            )::numeric * 100.0 / nullif(count(*)::numeric, 0),
            1
          ),
          0::numeric
        ) as pct_with_text,
        (select count(*)::int from public.track_ratings) as track_ratings_total,
        pg_catalog.round(avg(r.score)::numeric, 1) as avg_score
      from public.reviews r
    ),
    social_stats as (
      select
        (select count(*)::int from public.follows) as follows,
        (select count(*)::int from public.comments) as comments,
        (select count(*)::int from public.reactions) as reactions,
        (select count(*)::int from public.listen_queue) as listen_queue_items
    ),
    discovery_kinds as (
      select k.kind
      from (values ('known'), ('dislike')) as k(kind)
      union
      select distinct df.kind
      from public.discovery_feedback df
    ),
    discovery_counts as (
      select
        dk.kind,
        count(df.user_id)::int as cnt
      from discovery_kinds dk
      left join public.discovery_feedback df
        on df.kind = dk.kind
      group by dk.kind
    ),
    week_series as (
      select gs::date as week_start
      from pg_catalog.generate_series(
        v_current_week_start - interval '11 weeks',
        v_current_week_start,
        interval '1 week'
      ) as gs
    ),
    weekly_new_users as (
      select
        (pg_catalog.date_trunc('week', p.created_at at time zone 'UTC'))::date as week_start,
        count(*)::int as cnt
      from public.profiles p
      where p.created_at >= (v_current_week_start - interval '11 weeks') at time zone 'UTC'
      group by 1
    ),
    weekly_reviews as (
      select
        (pg_catalog.date_trunc('week', r.created_at at time zone 'UTC'))::date as week_start,
        count(*)::int as cnt
      from public.reviews r
      where r.created_at >= (v_current_week_start - interval '11 weeks') at time zone 'UTC'
      group by 1
    ),
    weekly_rows as (
      select
        ws.week_start,
        coalesce(wnu.cnt, 0)::int as new_users,
        coalesce(wr.cnt, 0)::int as reviews
      from week_series ws
      left join weekly_new_users wnu
        on wnu.week_start = ws.week_start
      left join weekly_reviews wr
        on wr.week_start = ws.week_start
      order by ws.week_start asc
    ),
    top_albums_rows as (
      select
        a.id as album_id,
        a.title,
        a.artist,
        a.cover_url,
        count(r.id)::int as review_count,
        pg_catalog.round(avg(r.score)::numeric, 1) as avg_score
      from public.reviews r
      join public.albums a
        on a.id = r.album_id
      group by a.id, a.title, a.artist, a.cover_url
      order by review_count desc, avg_score desc, a.title asc
      limit 5
    ),
    top_genres_rows as (
      select
        g.name,
        count(r.id)::int as review_count
      from public.reviews r
      join public.album_genres ag
        on ag.album_id = r.album_id
      join public.genres g
        on g.id = ag.genre_id
      group by g.id, g.name
      order by review_count desc, g.name asc
      limit 5
    )
  select pg_catalog.jsonb_build_object(
    'overview', (
      select pg_catalog.jsonb_build_object(
        'total_users', os.total_users,
        'new_users_7d', os.new_users_7d,
        'new_users_30d', os.new_users_30d,
        'active_users_7d', os.active_users_7d,
        'active_users_30d', os.active_users_30d
      )
      from overview_stats os
    ),
    'funnel', (
      select pg_catalog.jsonb_build_object(
        'signed_up', fs.signed_up,
        'with_username', fs.with_username,
        'in_a_group', fs.in_a_group,
        'rated_1_plus', fs.rated_1_plus,
        'rated_5_plus', fs.rated_5_plus
      )
      from funnel_stats fs
    ),
    'groups', (
      select pg_catalog.jsonb_build_object(
        'total', gs.total,
        'avg_members', gs.avg_members,
        'active_30d', gs.active_30d,
        'with_rounds_enabled', gs.with_rounds_enabled,
        'invites_created', gs.invites_created,
        'invites_accepted', gs.invites_accepted
      )
      from group_stats gs
    ),
    'rounds', (
      select pg_catalog.jsonb_build_object(
        'open_now', rs.open_now,
        'closed', rs.closed,
        'awaiting_pick', rs.awaiting_pick,
        'avg_participation_pct', rs.avg_participation_pct
      )
      from round_stats rs
    ),
    'reviews', (
      select pg_catalog.jsonb_build_object(
        'total', rvs.total,
        'last_7d', rvs.last_7d,
        'avg_per_active_user_30d', rvs.avg_per_active_user_30d,
        'pct_with_text', rvs.pct_with_text,
        'track_ratings_total', rvs.track_ratings_total,
        'avg_score', rvs.avg_score
      )
      from review_stats rvs
    ),
    'social', (
      select pg_catalog.jsonb_build_object(
        'follows', ss.follows,
        'comments', ss.comments,
        'reactions', ss.reactions,
        'listen_queue_items', ss.listen_queue_items
      )
      from social_stats ss
    ),
    'discovery', coalesce(
      (
        select pg_catalog.jsonb_object_agg(dc.kind, dc.cnt order by dc.kind)
        from discovery_counts dc
      ),
      '{}'::jsonb
    ),
    'weekly', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'week_start', wr.week_start,
            'new_users', wr.new_users,
            'reviews', wr.reviews
          )
          order by wr.week_start asc
        )
        from weekly_rows wr
      ),
      '[]'::jsonb
    ),
    'top_albums', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'album_id', tar.album_id,
            'title', tar.title,
            'artist', tar.artist,
            'cover_url', tar.cover_url,
            'review_count', tar.review_count,
            'avg_score', tar.avg_score
          )
        )
        from top_albums_rows tar
      ),
      '[]'::jsonb
    ),
    'top_genres', coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'name', tgr.name,
            'review_count', tgr.review_count
          )
        )
        from top_genres_rows tgr
      ),
      '[]'::jsonb
    ),
    'storage', pg_catalog.jsonb_build_object(
      'db_size_bytes', pg_catalog.pg_database_size(pg_catalog.current_database()),
      'limit_bytes', 524288000::bigint
    )
  )
  into v_result;

  return v_result;
end;
$$;

comment on function public.admin_usage_stats() is
  'Service-role-only aggregated product usage metrics for the /admin dashboard. Never touches auth.users.';

revoke all on function public.admin_usage_stats() from public, anon, authenticated;
grant execute on function public.admin_usage_stats() to service_role;

create or replace function public.admin_list_users(
  page_size int default 20,
  page_offset int default 0
)
returns table (
  user_id uuid,
  display_name text,
  username text,
  avatar_url text,
  avatar_color text,
  created_at timestamptz,
  last_activity_at timestamptz,
  review_count bigint,
  group_count bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit int := least(20, greatest(1, coalesce(page_size, 20)));
  v_offset int := greatest(0, coalesce(page_offset, 0));
begin
  return query
    with
      user_activity as (
        select r.user_id, greatest(r.created_at, r.updated_at) as activity_at
        from public.reviews r
        union all
        select tr.user_id, greatest(tr.created_at, tr.updated_at) as activity_at
        from public.track_ratings tr
        union all
        select c.user_id, greatest(c.created_at, coalesce(c.edited_at, c.created_at)) as activity_at
        from public.comments c
        union all
        select rx.user_id, rx.created_at as activity_at
        from public.reactions rx
        union all
        select gm.user_id, gm.joined_at as activity_at
        from public.group_members gm
        union all
        select rnd.picker_id as user_id, rnd.opens_at as activity_at
        from public.rounds rnd
        where rnd.picker_id is not null
          and rnd.album_id is not null
          and rnd.opens_at is not null
        union all
        select df.user_id, df.created_at as activity_at
        from public.discovery_feedback df
      ),
      last_activity as (
        select
          ua.user_id,
          max(ua.activity_at) as last_activity_at
        from user_activity ua
        group by ua.user_id
      ),
      review_counts as (
        select
          r.user_id,
          count(*)::bigint as review_count
        from public.reviews r
        group by r.user_id
      ),
      group_counts as (
        select
          gm.user_id,
          count(*)::bigint as group_count
        from public.group_members gm
        group by gm.user_id
      )
    select
      p.id as user_id,
      p.display_name,
      p.username::text as username,
      p.avatar_url,
      p.avatar_color,
      p.created_at,
      la.last_activity_at,
      coalesce(rc.review_count, 0)::bigint as review_count,
      coalesce(gc.group_count, 0)::bigint as group_count,
      count(*) over ()::bigint as total_count
    from public.profiles p
    left join last_activity la
      on la.user_id = p.id
    left join review_counts rc
      on rc.user_id = p.id
    left join group_counts gc
      on gc.user_id = p.id
    order by la.last_activity_at desc nulls last, p.created_at desc, p.id asc
    limit v_limit
    offset v_offset;
end;
$$;

comment on function public.admin_list_users(int, int) is
  'Service-role-only paginated list of users with activity summary for the /admin dashboard. Clamps page_size to 1..20 and never returns auth.users data or email.';

revoke all on function public.admin_list_users(int, int) from public, anon, authenticated;
grant execute on function public.admin_list_users(int, int) to service_role;

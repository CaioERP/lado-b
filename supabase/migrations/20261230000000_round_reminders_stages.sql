-- Lembretes escalonados de fim de rodada
-- Rewrites public.send_round_reminders() so members who haven't rated the round's album get up to four
-- round_closing_soon reminders (stage in payload.reminder_stage): 'mid' (floor(D/2) whole days left, rounds of
-- 7+ days), '48h', '24h' and '3h'. Steps 1 (pick deadline), 3 (round_revealed sweep) and 4 (pending mentions)
-- are unchanged from M9. No table changes.
-- See docs/superpowers/specs/2026-12-20-lembretes-rodada-design.md.

create or replace function public.send_round_reminders()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_count int := 0;
  v_step int := 0;
  v_closed_round_id uuid;
begin
  -- 1. Picker deadline within 12 hours.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    r.picker_id,
    'pick_deadline_soon',
    pg_catalog.jsonb_build_object(
      'round_id', r.id,
      'round_number', r.number,
      'group_id', r.group_id,
      'group_name', g.name,
      'picker_deadline', r.picker_deadline
    ),
    'round:' || r.id::text
      || ':picker:' || r.picker_id::text
      || ':deadline:' || pg_catalog.floor(extract(epoch from r.picker_deadline))::bigint::text
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.group_members gm
    on gm.group_id = r.group_id
    and gm.user_id = r.picker_id
  where r.album_id is null
    and r.picker_id is not null
    and r.picker_deadline > v_now
    and r.picker_deadline <= v_now + interval '12 hours'
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- 2a. Mid-window reminder: rounds of 7+ days, when floor(D/2) whole days are left (D = round length in
  --     whole days) and still more than 60h to go (keeps it well apart from the 48h reminder, and still lets a
  --     7-day round fire at 72h despite the 15-min cron granularity) -> notify members who haven't rated yet.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    gm.user_id,
    'round_closing_soon',
    pg_catalog.jsonb_build_object(
      'round_id', r.id,
      'round_number', r.number,
      'group_id', r.group_id,
      'group_name', g.name,
      'album_id', r.album_id,
      'album_title', a.title,
      'closes_at', r.closes_at,
      'reminder_stage', 'mid'
    ),
    'round:' || r.id::text || ':mid'
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.albums a
    on a.id = r.album_id
  join public.group_members gm
    on gm.group_id = r.group_id
  where r.album_id is not null
    and r.opens_at is not null
    and r.closes_at is not null
    and r.opens_at <= v_now
    and r.closes_at > v_now
    and r.closes_at - r.opens_at >= interval '7 days'
    and r.closes_at > v_now + interval '60 hours'
    and r.closes_at <= v_now + pg_catalog.make_interval(
      days => (pg_catalog.floor(extract(epoch from (r.closes_at - r.opens_at)) / 86400))::int / 2
    )
    and not exists (
      select 1
      from public.reviews rev
      where rev.user_id = gm.user_id
        and rev.album_id = r.album_id
    )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- 2b. Two-day reminder: round longer than 72h closing within 48h (but not yet within 24h)
  --     -> notify members who haven't rated yet.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    gm.user_id,
    'round_closing_soon',
    pg_catalog.jsonb_build_object(
      'round_id', r.id,
      'round_number', r.number,
      'group_id', r.group_id,
      'group_name', g.name,
      'album_id', r.album_id,
      'album_title', a.title,
      'closes_at', r.closes_at,
      'reminder_stage', '48h'
    ),
    'round:' || r.id::text || ':48h'
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.albums a
    on a.id = r.album_id
  join public.group_members gm
    on gm.group_id = r.group_id
  where r.album_id is not null
    and r.opens_at is not null
    and r.closes_at is not null
    and r.opens_at <= v_now
    and r.closes_at > v_now
    and r.closes_at - r.opens_at > interval '72 hours'
    and r.closes_at > v_now + interval '24 hours'
    and r.closes_at <= v_now + interval '48 hours'
    and not exists (
      select 1
      from public.reviews rev
      where rev.user_id = gm.user_id
        and rev.album_id = r.album_id
    )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- 2c. One-day reminder: open round closing within 24 hours (but not yet within 3h, where the
  --     last-call reminder below takes over) -> notify members who haven't rated yet.
  --     Keeps the legacy dedupe_key so rows already sent keep deduping.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    gm.user_id,
    'round_closing_soon',
    pg_catalog.jsonb_build_object(
      'round_id', r.id,
      'round_number', r.number,
      'group_id', r.group_id,
      'group_name', g.name,
      'album_id', r.album_id,
      'album_title', a.title,
      'closes_at', r.closes_at,
      'reminder_stage', '24h'
    ),
    'round:' || r.id::text
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.albums a
    on a.id = r.album_id
  join public.group_members gm
    on gm.group_id = r.group_id
  where r.album_id is not null
    and r.opens_at is not null
    and r.closes_at is not null
    and r.opens_at <= v_now
    and r.closes_at > v_now + interval '3 hours'
    and r.closes_at <= v_now + interval '24 hours'
    and not exists (
      select 1
      from public.reviews rev
      where rev.user_id = gm.user_id
        and rev.album_id = r.album_id
    )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- 2d. Last-call reminder: open round closing within 3 hours -> notify members who still haven't rated.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    gm.user_id,
    'round_closing_soon',
    pg_catalog.jsonb_build_object(
      'round_id', r.id,
      'round_number', r.number,
      'group_id', r.group_id,
      'group_name', g.name,
      'album_id', r.album_id,
      'album_title', a.title,
      'closes_at', r.closes_at,
      'reminder_stage', '3h'
    ),
    'round:' || r.id::text || ':3h'
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.albums a
    on a.id = r.album_id
  join public.group_members gm
    on gm.group_id = r.group_id
  where r.album_id is not null
    and r.opens_at is not null
    and r.closes_at is not null
    and r.opens_at <= v_now
    and r.closes_at > v_now
    and r.closes_at <= v_now + interval '3 hours'
    and not exists (
      select 1
      from public.reviews rev
      where rev.user_id = gm.user_id
        and rev.album_id = r.album_id
    )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- 3. Recently closed rounds (last 48h) -> ensure round_revealed fired for all members.
  for v_closed_round_id in
    select r.id
    from public.rounds r
    where r.album_id is not null
      and r.closes_at is not null
      and r.closes_at <= v_now
      and r.closes_at > v_now - interval '48 hours'
  loop
    v_step := public._notify_round_revealed(v_closed_round_id);
    v_count := v_count + v_step;
  end loop;

  -- 4. Sweep any remaining pending @mentions that have become visible.
  v_step := public._deliver_all_visible_pending_mentions();
  v_count := v_count + v_step;

  return v_count;
end;
$$;

comment on function public.send_round_reminders() is
  'Scheduler-only function (revoked from clients). Emits deduped pick_deadline_soon (~12h), staged round_closing_soon reminders (mid-window, ~48h, ~24h and ~3h last call; payload.reminder_stage), round_revealed notifications, and releases deferred @mention notifications once visible.';

revoke all on function public.send_round_reminders() from public, anon, authenticated;

-- M8c: Web Push notifications (subscriptions, preferences, pg_net Vault trigger, and 3h closing reminder).

-- =============================================================================
-- 1. Enable pg_net for asynchronous HTTP dispatch from DB triggers
-- =============================================================================

create extension if not exists pg_net with schema extensions;

-- =============================================================================
-- 2. Push subscriptions (owner select/insert/delete; max 10 per user)
-- =============================================================================

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  constraint push_subscriptions_endpoint_https_check check (
    endpoint like 'https://%'
    and char_length(endpoint) between 12 and 2048
  ),
  constraint push_subscriptions_p256dh_length_check check (
    char_length(pg_catalog.btrim(p256dh)) between 20 and 512
  ),
  constraint push_subscriptions_auth_length_check check (
    char_length(pg_catalog.btrim(auth)) between 10 and 256
  ),
  constraint push_subscriptions_user_agent_length_check check (
    user_agent is null or char_length(user_agent) <= 512
  )
);

comment on table public.push_subscriptions is
  'Browser Web Push subscriptions per user (capped at 10 per user). Owner can select, insert, and delete own rows.';

create index push_subscriptions_user_created_idx
  on public.push_subscriptions (user_id, created_at desc);

create or replace function public.enforce_push_subscription_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  perform 1
  from public.profiles p
  where p.id = new.user_id
  for update;

  select count(*)::int
    into v_count
  from public.push_subscriptions ps
  where ps.user_id = new.user_id;

  if v_count >= 10 then
    raise exception 'push_subscription_limit_exceeded' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_push_subscription_limit() from public, anon, authenticated;

drop trigger if exists push_subscriptions_limit_trg on public.push_subscriptions;
create trigger push_subscriptions_limit_trg
  before insert on public.push_subscriptions
  for each row
  execute function public.enforce_push_subscription_limit();

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from anon, authenticated;
grant select, insert, delete on table public.push_subscriptions to authenticated;
grant select, update, delete on table public.push_subscriptions to service_role;

create policy "Users can view own push subscriptions"
  on public.push_subscriptions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create own push subscriptions"
  on public.push_subscriptions
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own push subscriptions"
  on public.push_subscriptions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================================
-- 3. Push preferences (owner-only; missing row means all kinds enabled)
-- =============================================================================

create table public.push_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  disabled_kinds text[] not null default '{}'::text[],
  updated_at timestamptz not null default now(),
  constraint push_preferences_disabled_kinds_check check (
    disabled_kinds <@ array[
      'round_opened',
      'your_turn_to_pick',
      'pick_deadline_soon',
      'round_closing_soon',
      'round_revealed',
      'new_follower',
      'reaction',
      'comment',
      'weekly_retro'
    ]::text[]
  )
);

comment on table public.push_preferences is
  'Per-user disabled notification kinds for Web Push. Absence of a row means every notification kind is enabled.';

create or replace function public.set_push_preferences_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.set_push_preferences_updated_at() from public, anon, authenticated;

drop trigger if exists push_preferences_updated_at_trg on public.push_preferences;
create trigger push_preferences_updated_at_trg
  before update on public.push_preferences
  for each row
  execute function public.set_push_preferences_updated_at();

alter table public.push_preferences enable row level security;
revoke all on table public.push_preferences from anon, authenticated;
grant select, insert, update, delete on table public.push_preferences to authenticated;
grant select on table public.push_preferences to service_role;

create policy "Users can view own push preferences"
  on public.push_preferences
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert own push preferences"
  on public.push_preferences
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own push preferences"
  on public.push_preferences
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own push preferences"
  on public.push_preferences
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- =============================================================================
-- 4. AFTER INSERT trigger on public.notifications -> async pg_net dispatch
-- =============================================================================

create or replace function public.dispatch_notification_push()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispatch_url text;
  v_dispatch_secret text;
begin
  -- Fast path: skip if the user has no registered push subscriptions.
  if not exists (
    select 1
    from public.push_subscriptions ps
    where ps.user_id = new.user_id
  ) then
    return new;
  end if;

  -- Skip if the user explicitly muted this notification kind.
  if exists (
    select 1
    from public.push_preferences pp
    where pp.user_id = new.user_id
      and new.kind = any(pp.disabled_kinds)
  ) then
    return new;
  end if;

  select pg_catalog.btrim(ds.decrypted_secret)
    into v_dispatch_url
  from vault.decrypted_secrets ds
  where ds.name = 'push_dispatch_url'
  limit 1;

  select pg_catalog.btrim(ds.decrypted_secret)
    into v_dispatch_secret
  from vault.decrypted_secrets ds
  where ds.name = 'push_dispatch_secret'
  limit 1;

  -- No-op when Vault secrets are not configured (e.g. local/dev environments).
  if v_dispatch_url is null or v_dispatch_url = ''
    or v_dispatch_secret is null or v_dispatch_secret = ''
  then
    return new;
  end if;

  perform net.http_post(
    url := v_dispatch_url,
    body := pg_catalog.jsonb_build_object('notification_id', new.id),
    headers := pg_catalog.jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_dispatch_secret
    ),
    timeout_milliseconds := 5000
  );

  return new;
exception
  when others then
    -- Push dispatch must never roll back or break in-app notification inserts.
    return new;
end;
$$;

comment on function public.dispatch_notification_push() is
  'AFTER INSERT trigger on public.notifications. Enqueues an async pg_net HTTP POST to the push dispatch endpoint using Vault secrets push_dispatch_url and push_dispatch_secret. Fails open so notification inserts never break.';

revoke all on function public.dispatch_notification_push() from public, anon, authenticated;

drop trigger if exists notifications_dispatch_push_trg on public.notifications;
create trigger notifications_dispatch_push_trg
  after insert on public.notifications
  for each row
  execute function public.dispatch_notification_push();

-- =============================================================================
-- 5. Extend send_round_reminders() with a ~3h last-call round_closing_soon reminder
-- =============================================================================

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

  -- 2a. Open round closing within 24 hours -> notify members who haven't rated yet.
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
      'closes_at', r.closes_at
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
    and r.closes_at > v_now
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

  -- 2b. Last-call reminder: open round closing within 3 hours -> notify members who still haven't rated.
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
      'closes_at', r.closes_at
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

  return v_count;
end;
$$;

comment on function public.send_round_reminders() is
  'Scheduler-only function (revoked from clients). Emits deduped pick_deadline_soon (~12h), round_closing_soon (~24h and ~3h last call), and round_revealed notifications.';

revoke all on function public.send_round_reminders() from public, anon, authenticated;

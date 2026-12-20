-- M9: Menções (marcar membros na indicação + @pessoa e #disco em reviews)
-- Adds:
--   1. New notification kinds ('group_album_tag', 'review_mention') in notifications & push_preferences
--   2. public.group_album_tags with composite FKs to group_albums & group_members (auto-cascade on leave)
--   3. public.review_mentions with blind-safe RLS & deferred notification delivery on reveal or self-review
-- See docs/superpowers/specs/2026-12-19-mencoes-design.md.

-- =============================================================================
-- 1. Extend notification kinds on notifications and push_preferences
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
      'weekly_retro',
      'group_album_tag',
      'review_mention'
    )
  );

alter table public.push_preferences
  drop constraint if exists push_preferences_disabled_kinds_check;

alter table public.push_preferences
  add constraint push_preferences_disabled_kinds_check check (
    disabled_kinds <@ array[
      'round_opened',
      'your_turn_to_pick',
      'pick_deadline_soon',
      'round_closing_soon',
      'round_revealed',
      'new_follower',
      'reaction',
      'comment',
      'weekly_retro',
      'group_album_tag',
      'review_mention'
    ]::text[]
  );

-- =============================================================================
-- 2. Group album indication tags ("Quem vai gostar?")
-- =============================================================================

create table public.group_album_tags (
  group_id uuid not null,
  album_id uuid not null,
  user_id uuid not null,
  tagged_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, album_id, user_id),
  constraint group_album_tags_group_album_fkey
    foreign key (group_id, album_id)
    references public.group_albums (group_id, album_id)
    on delete cascade,
  constraint group_album_tags_member_fkey
    foreign key (group_id, user_id)
    references public.group_members (group_id, user_id)
    on delete cascade,
  constraint group_album_tags_no_self_check check (user_id <> tagged_by)
);

comment on table public.group_album_tags is
  'Members tagged on a group album indication ("Quem vai gostar?"). Composite FK to group_members guarantees only current members can be tagged and cascades automatically if a member leaves.';

create index group_album_tags_user_id_idx
  on public.group_album_tags (user_id);

create index group_album_tags_tagged_by_idx
  on public.group_album_tags (tagged_by);

alter table public.group_album_tags enable row level security;
revoke all on table public.group_album_tags from anon, authenticated;
grant select, delete on table public.group_album_tags to authenticated;
grant insert (group_id, album_id, user_id, tagged_by) on table public.group_album_tags to authenticated;

create policy "Group album tags are viewable by group members"
  on public.group_album_tags
  for select
  to authenticated
  using (public.is_group_member(group_id));

create policy "Album recommender can tag other group members"
  on public.group_album_tags
  for insert
  to authenticated
  with check (
    tagged_by = (select auth.uid())
    and user_id <> (select auth.uid())
    and public.is_group_member(group_id)
    and exists (
      select 1
      from public.group_albums ga
      where ga.group_id = group_album_tags.group_id
        and ga.album_id = group_album_tags.album_id
        and ga.added_by = (select auth.uid())
    )
  );

create policy "Recommender or group admins can remove group album tags"
  on public.group_album_tags
  for delete
  to authenticated
  using (
    public.is_group_member(group_id)
    and (
      tagged_by = (select auth.uid())
      or public.is_group_admin(group_id)
    )
  );

create or replace function public.notify_on_group_album_tag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor record;
  v_group_name text;
  v_album_title text;
begin
  if new.user_id = new.tagged_by then
    return new;
  end if;

  select p.username::text as username, p.display_name
    into v_actor
  from public.profiles p
  where p.id = new.tagged_by;

  select g.name
    into v_group_name
  from public.groups g
  where g.id = new.group_id;

  select a.title
    into v_album_title
  from public.albums a
  where a.id = new.album_id;

  if v_actor.display_name is null or v_group_name is null or v_album_title is null then
    return new;
  end if;

  insert into public.notifications (user_id, kind, payload, dedupe_key)
  values (
    new.user_id,
    'group_album_tag',
    pg_catalog.jsonb_build_object(
      'actor_id', new.tagged_by,
      'actor_username', v_actor.username,
      'actor_display_name', v_actor.display_name,
      'group_id', new.group_id,
      'group_name', v_group_name,
      'album_id', new.album_id,
      'album_title', v_album_title
    ),
    'group:' || new.group_id::text || ':album:' || new.album_id::text
  )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  return new;
end;
$$;

revoke all on function public.notify_on_group_album_tag() from public, anon, authenticated;

drop trigger if exists group_album_tags_notify_tagged on public.group_album_tags;
create trigger group_album_tags_notify_tagged
  after insert on public.group_album_tags
  for each row
  execute function public.notify_on_group_album_tag();

-- =============================================================================
-- 3. Review mentions (@pessoa) & blind-safe notification delivery
-- =============================================================================

create table public.review_mentions (
  review_id uuid not null references public.reviews (id) on delete cascade,
  mentioned_user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  notified_at timestamptz,
  primary key (review_id, mentioned_user_id)
);

comment on table public.review_mentions is
  'Users mentioned with @ inside a review body. Notification delivery is strictly gated by _is_review_visible_to_internal() so blind-round reviews never leak before reveal or self-review.';

create index review_mentions_pending_user_idx
  on public.review_mentions (mentioned_user_id)
  where notified_at is null;

create index review_mentions_pending_review_idx
  on public.review_mentions (review_id)
  where notified_at is null;

alter table public.review_mentions enable row level security;
revoke all on table public.review_mentions from anon, authenticated;
grant select, delete on table public.review_mentions to authenticated;
grant insert (review_id, mentioned_user_id) on table public.review_mentions to authenticated;

create policy "Review mentions are viewable when parent review is visible"
  on public.review_mentions
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_mentions.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Review authors can add mentions to own reviews"
  on public.review_mentions
  for insert
  to authenticated
  with check (
    mentioned_user_id <> (select auth.uid())
    and exists (
      select 1
      from public.reviews r
      where r.id = review_mentions.review_id
        and r.user_id = (select auth.uid())
    )
  );

create policy "Review authors can remove mentions from own reviews"
  on public.review_mentions
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_mentions.review_id
        and r.user_id = (select auth.uid())
    )
  );

-- Internal blind-safe delivery helper for a single (review_id, mentioned_user_id) pair.
create or replace function public._deliver_review_mention_notification(
  p_review_id uuid,
  p_mentioned_user_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_review record;
begin
  if p_review_id is null or p_mentioned_user_id is null then
    return false;
  end if;

  select
    r.id,
    r.user_id as author_id,
    r.album_id,
    p.username::text as author_username,
    p.display_name as author_display_name,
    a.title as album_title
    into v_review
  from public.reviews r
  join public.profiles p
    on p.id = r.user_id
  join public.albums a
    on a.id = r.album_id
  where r.id = p_review_id;

  if not found or v_review.author_id = p_mentioned_user_id then
    return false;
  end if;

  -- Blind-round safety: never notify if the mentioned user cannot see the review yet.
  if not public._is_review_visible_to_internal(
    v_review.author_id,
    v_review.album_id,
    p_mentioned_user_id
  ) then
    return false;
  end if;

  insert into public.notifications (user_id, kind, payload, dedupe_key)
  values (
    p_mentioned_user_id,
    'review_mention',
    pg_catalog.jsonb_build_object(
      'actor_id', v_review.author_id,
      'actor_username', v_review.author_username,
      'actor_display_name', v_review.author_display_name,
      'review_id', v_review.id,
      'album_id', v_review.album_id,
      'album_title', v_review.album_title
    ),
    'review:' || v_review.id::text
  )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  update public.review_mentions rm
  set notified_at = pg_catalog.now()
  where rm.review_id = p_review_id
    and rm.mentioned_user_id = p_mentioned_user_id
    and rm.notified_at is null;

  return true;
end;
$$;

revoke all on function public._deliver_review_mention_notification(uuid, uuid) from public, anon, authenticated;

-- Deliver all newly visible pending mentions for a specific album (called on round reveal).
create or replace function public._deliver_pending_mentions_for_album(p_album_id uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_delivered int := 0;
begin
  if p_album_id is null then
    return 0;
  end if;

  for v_row in
    select rm.review_id, rm.mentioned_user_id
    from public.review_mentions rm
    join public.reviews r
      on r.id = rm.review_id
    where r.album_id = p_album_id
      and rm.notified_at is null
  loop
    if public._deliver_review_mention_notification(v_row.review_id, v_row.mentioned_user_id) then
      v_delivered := v_delivered + 1;
    end if;
  end loop;

  return v_delivered;
end;
$$;

revoke all on function public._deliver_pending_mentions_for_album(uuid) from public, anon, authenticated;

-- Scheduled sweep for any pending mentions that became visible (e.g. round expiry or member departure).
create or replace function public._deliver_all_visible_pending_mentions()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_delivered int := 0;
begin
  for v_row in
    select rm.review_id, rm.mentioned_user_id
    from public.review_mentions rm
    where rm.notified_at is null
  loop
    if public._deliver_review_mention_notification(v_row.review_id, v_row.mentioned_user_id) then
      v_delivered := v_delivered + 1;
    end if;
  end loop;

  return v_delivered;
end;
$$;

revoke all on function public._deliver_all_visible_pending_mentions() from public, anon, authenticated;

-- Trigger 3a: Deliver immediately on mention insert if review is already visible to target.
create or replace function public.notify_on_review_mention()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._deliver_review_mention_notification(new.review_id, new.mentioned_user_id);
  return new;
end;
$$;

revoke all on function public.notify_on_review_mention() from public, anon, authenticated;

drop trigger if exists review_mentions_notify on public.review_mentions;
create trigger review_mentions_notify
  after insert on public.review_mentions
  for each row
  execute function public.notify_on_review_mention();

-- Trigger 3b: When a user publishes their own review on an album, deliver any pending mentions
-- of that user in other reviews of the same album (since they can now see those reviews).
create or replace function public.deliver_pending_mentions_on_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  for v_row in
    select rm.review_id, rm.mentioned_user_id
    from public.review_mentions rm
    join public.reviews r
      on r.id = rm.review_id
    where rm.mentioned_user_id = new.user_id
      and rm.notified_at is null
      and r.album_id = new.album_id
      and r.id <> new.id
  loop
    perform public._deliver_review_mention_notification(v_row.review_id, v_row.mentioned_user_id);
  end loop;

  return new;
end;
$$;

revoke all on function public.deliver_pending_mentions_on_review() from public, anon, authenticated;

drop trigger if exists reviews_deliver_pending_mentions on public.reviews;
create trigger reviews_deliver_pending_mentions
  after insert on public.reviews
  for each row
  execute function public.deliver_pending_mentions_on_review();

-- =============================================================================
-- 4. Hook deferred mention delivery into round reveal & scheduled reminders
-- =============================================================================

create or replace function public._notify_round_revealed(p_round_id uuid)
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_round record;
  v_inserted int := 0;
begin
  select
    r.id,
    r.group_id,
    r.number,
    r.album_id,
    r.closes_at,
    g.name as group_name,
    a.title as album_title
    into v_round
  from public.rounds r
  join public.groups g
    on g.id = r.group_id
  join public.albums a
    on a.id = r.album_id
  where r.id = p_round_id
    and r.album_id is not null
    and r.closes_at is not null
    and r.closes_at <= pg_catalog.now();

  if not found then
    return 0;
  end if;

  -- Blind-safe: carries NO scores, bodies, or tags.
  insert into public.notifications (user_id, kind, payload, dedupe_key)
  select
    gm.user_id,
    'round_revealed',
    pg_catalog.jsonb_build_object(
      'round_id', v_round.id,
      'round_number', v_round.number,
      'group_id', v_round.group_id,
      'group_name', v_round.group_name,
      'album_id', v_round.album_id,
      'album_title', v_round.album_title
    ),
    'round:' || v_round.id::text
  from public.group_members gm
  where gm.group_id = v_round.group_id
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  get diagnostics v_inserted = row_count;

  -- Release any deferred @mentions for reviews on this round's album that are now visible.
  perform public._deliver_pending_mentions_for_album(v_round.album_id);

  return v_inserted;
end;
$$;

revoke all on function public._notify_round_revealed(uuid) from public, anon, authenticated;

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

  -- 4. Sweep any remaining pending @mentions that have become visible.
  v_step := public._deliver_all_visible_pending_mentions();
  v_count := v_count + v_step;

  return v_count;
end;
$$;

comment on function public.send_round_reminders() is
  'Scheduler-only function (revoked from clients). Emits deduped pick_deadline_soon (~12h), round_closing_soon (~24h and ~3h last call), round_revealed notifications, and releases deferred @mention notifications once visible.';

revoke all on function public.send_round_reminders() from public, anon, authenticated;

-- M5: group rounds, rotation, lazy & scheduled advancement, round progress,
-- and the database-enforced blind rule in review_visible_to().
-- See docs/ROADMAP.md sections 2 and 6.

-- 1. Add rounds_enabled flag to groups and extend column-level UPDATE grant.

alter table public.groups
  add column if not exists rounds_enabled boolean not null default false;

grant update (rounds_enabled) on table public.groups to authenticated;

-- 2. Rounds table (state is derived from album_id, picker_deadline, opens_at, closes_at).

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  number int not null,
  album_id uuid references public.albums (id) on delete cascade,
  picker_id uuid references public.profiles (id) on delete set null,
  picker_rotation_order int,
  picker_deadline timestamptz not null,
  opens_at timestamptz,
  closes_at timestamptz,
  created_at timestamptz not null default now(),
  constraint rounds_group_number_key unique (group_id, number),
  constraint rounds_number_positive_check check (number >= 1),
  constraint rounds_picker_rotation_order_positive_check check (
    picker_rotation_order is null or picker_rotation_order >= 1
  ),
  constraint rounds_pick_timestamps_check check (
    (album_id is null and opens_at is null and closes_at is null)
    or (
      album_id is not null
      and opens_at is not null
      and closes_at is not null
      and closes_at > opens_at
    )
  )
);

comment on table public.rounds is
  'Group listening rounds. State is derived: awaiting pick (album_id is null and now < picker_deadline), open (opens_at <= now < closes_at), closed (now >= closes_at).';

-- At most one unpicked (awaiting pick) round per group at the index level.
create unique index rounds_one_awaiting_pick_per_group_idx
  on public.rounds (group_id)
  where album_id is null;

-- Fast latest round lookup per group.
create index rounds_group_number_desc_idx
  on public.rounds (group_id, number desc);

-- Fast blind-rule lookup in review_visible_to(): open rounds for an album.
create index rounds_album_closes_at_idx
  on public.rounds (album_id, closes_at)
  where album_id is not null;

-- Fast scan for scheduled advancement of open rounds.
create index rounds_open_closes_at_idx
  on public.rounds (closes_at)
  where closes_at is not null;

-- Covering index for author/reader shared-group checks in review_visible_to().
create index if not exists group_members_user_group_idx
  on public.group_members (user_id, group_id);

-- 3. Enforce at most one non-closed round per group (awaiting pick OR open).
-- Consistent lock order: lock groups row first.

create or replace function public.enforce_single_active_round()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
begin
  perform 1 from public.groups g where g.id = new.group_id for update;

  if new.closes_at is null or new.closes_at > v_now then
    if exists (
      select 1
      from public.rounds r
      where r.group_id = new.group_id
        and r.id is distinct from new.id
        and (r.closes_at is null or r.closes_at > v_now)
    ) then
      raise exception 'active_round_already_exists' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_single_active_round() from public, anon, authenticated;

create trigger rounds_enforce_single_active
  before insert or update on public.rounds
  for each row
  execute function public.enforce_single_active_round();

-- 4. Row Level Security and explicit grants on rounds.
-- Members can read rounds; all mutations happen through SECURITY DEFINER RPC functions.

alter table public.rounds enable row level security;
revoke all on table public.rounds from anon, authenticated;
grant select on table public.rounds to authenticated;

create policy "Rounds are viewable by group members"
  on public.rounds
  for select
  to authenticated
  using (public.is_group_member(group_id));

-- 5. THE BLIND RULE: single source of truth for review visibility.
-- A review is HIDDEN from reader_id when ALL hold:
--   1. reader_id <> author_id;
--   2. there is a round with opens_at <= now() < closes_at for that album;
--   3. in a group where BOTH author_id and reader_id are members;
--   4. reader_id has no review of that album.
-- Otherwise visible. Strangers who share no group with the author still see the review.
-- Anti-probing: if reader_id is null or distinct from auth.uid(), returns false.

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
    when reader_id is null or reader_id is distinct from (select auth.uid()) then false
    when author_id is null or album_id is null then false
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
  'Single source of truth for blind-round review visibility. Rejects reader_id <> auth.uid(); hides reviews of an album in an open round shared by author and reader until the reader rates the album or closes_at passes. Strangers sharing no group still see the review.';

revoke all on function public.review_visible_to(uuid, uuid, uuid) from public, anon;
grant execute on function public.review_visible_to(uuid, uuid, uuid) to authenticated;

-- 6. Internal locked advancement helper (caller MUST hold FOR UPDATE lock on public.groups).
-- Handles:
--   - creating Round 1 if rounds_enabled and no rounds exist;
--   - creating Round N+1 if rounds_enabled and latest round has closed (closes_at <= now);
--   - removing an unpicked awaiting-pick round if rounds_enabled was turned off;
--   - skipping a picker who left the group;
--   - looping over one or more expired picker deadlines until the state is current.

create or replace function public._advance_group_rounds_locked(p_group_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_group record;
  v_latest record;
  v_member_ids uuid[];
  v_member_orders int[];
  v_member_count int;
  v_last_order int;
  v_next_idx int;
  v_current_idx int;
  v_new_deadline timestamptz;
  v_timeout_interval interval;
  v_timeout_seconds double precision;
  v_skips bigint;
  v_created_id uuid;
begin
  select g.id, g.rounds_enabled, g.picker_timeout_hours
    into v_group
  from public.groups g
  where g.id = p_group_id;

  if not found then
    return null;
  end if;

  v_timeout_interval := pg_catalog.make_interval(hours => v_group.picker_timeout_hours);
  v_timeout_seconds := v_group.picker_timeout_hours * 3600.0;

  select
    pg_catalog.array_agg(gm.user_id order by gm.rotation_order asc, gm.joined_at asc, gm.user_id asc),
    pg_catalog.array_agg(gm.rotation_order order by gm.rotation_order asc, gm.joined_at asc, gm.user_id asc)
    into v_member_ids, v_member_orders
  from public.group_members gm
  where gm.group_id = p_group_id;

  v_member_count := coalesce(pg_catalog.array_length(v_member_ids, 1), 0);
  if v_member_count = 0 then
    return null;
  end if;

  select r.*
    into v_latest
  from public.rounds r
  where r.group_id = p_group_id
  order by r.number desc
  limit 1
  for update;

  -- Case 1: No rounds exist yet.
  if not found then
    if not v_group.rounds_enabled then
      return null;
    end if;

    insert into public.rounds (
      group_id,
      number,
      picker_id,
      picker_rotation_order,
      picker_deadline
    )
    values (
      p_group_id,
      1,
      v_member_ids[1],
      v_member_orders[1],
      v_now + v_timeout_interval
    )
    returning id into v_created_id;

    return v_created_id;
  end if;

  -- Case 2: Latest round is OPEN (album picked and closes_at > now).
  if v_latest.album_id is not null and v_latest.closes_at > v_now then
    return v_latest.id;
  end if;

  -- Case 3: Latest round is CLOSED (album picked and closes_at <= now).
  if v_latest.album_id is not null and v_latest.closes_at <= v_now then
    if not v_group.rounds_enabled then
      return null;
    end if;

    v_last_order := coalesce(
      v_latest.picker_rotation_order,
      (
        select gm.rotation_order
        from public.group_members gm
        where gm.group_id = p_group_id
          and gm.user_id = v_latest.picker_id
      ),
      0
    );

    v_next_idx := 1;
    for i in 1..v_member_count loop
      if v_member_orders[i] > v_last_order then
        v_next_idx := i;
        exit;
      end if;
    end loop;

    insert into public.rounds (
      group_id,
      number,
      picker_id,
      picker_rotation_order,
      picker_deadline
    )
    values (
      p_group_id,
      v_latest.number + 1,
      v_member_ids[v_next_idx],
      v_member_orders[v_next_idx],
      v_now + v_timeout_interval
    )
    returning id into v_created_id;

    return v_created_id;
  end if;

  -- Case 4: Latest round is AWAITING PICK (album_id is null).
  if not v_group.rounds_enabled then
    delete from public.rounds r where r.id = v_latest.id;
    return null;
  end if;

  v_current_idx := null;
  for i in 1..v_member_count loop
    if v_member_ids[i] = v_latest.picker_id then
      v_current_idx := i;
      exit;
    end if;
  end loop;

  -- Subcase 4a: Assigned picker left the group -> advance to next active member with a fresh deadline.
  if v_current_idx is null then
    v_last_order := coalesce(v_latest.picker_rotation_order, 0);
    v_next_idx := 1;
    for i in 1..v_member_count loop
      if v_member_orders[i] > v_last_order then
        v_next_idx := i;
        exit;
      end if;
    end loop;

    update public.rounds r
    set
      picker_id = v_member_ids[v_next_idx],
      picker_rotation_order = v_member_orders[v_next_idx],
      picker_deadline = v_now + v_timeout_interval
    where r.id = v_latest.id;

    return v_latest.id;
  end if;

  -- Subcase 4b: Assigned picker is active and still within deadline.
  if v_latest.picker_deadline > v_now then
    if v_latest.picker_rotation_order is null then
      update public.rounds r
      set picker_rotation_order = v_member_orders[v_current_idx]
      where r.id = v_latest.id;
    end if;
    return v_latest.id;
  end if;

  -- Subcase 4c: Picker deadline expired -> advance through every missed timeout window.
  v_new_deadline := v_latest.picker_deadline;
  v_next_idx := v_current_idx;

  v_skips := pg_catalog.floor(
    extract(epoch from (v_now - v_new_deadline)) / v_timeout_seconds
  )::bigint + 1;

  if v_skips > 50 then
    v_next_idx := ((v_current_idx - 1 + (v_skips % v_member_count)) % v_member_count)::int + 1;
    v_new_deadline := v_new_deadline + (v_timeout_interval * v_skips::double precision);
  end if;

  while v_new_deadline <= v_now loop
    v_next_idx := (v_next_idx % v_member_count) + 1;
    v_new_deadline := v_new_deadline + v_timeout_interval;
  end loop;

  update public.rounds r
  set
    picker_id = v_member_ids[v_next_idx],
    picker_rotation_order = v_member_orders[v_next_idx],
    picker_deadline = v_new_deadline
  where r.id = v_latest.id;

  return v_latest.id;
end;
$$;

revoke all on function public._advance_group_rounds_locked(uuid) from public, anon, authenticated;

-- 7. Public SECURITY DEFINER RPCs for round lifecycle (consistent lock order: groups first).

create or replace function public.start_rounds(group_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_role text;
  v_round_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  perform 1 from public.groups g where g.id = start_rounds.group_id for update;
  if not found then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select gm.role
    into v_role
  from public.group_members gm
  where gm.group_id = start_rounds.group_id
    and gm.user_id = v_caller_id;

  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  update public.groups g
  set rounds_enabled = true
  where g.id = start_rounds.group_id;

  v_round_id := public._advance_group_rounds_locked(start_rounds.group_id);
  return v_round_id;
end;
$$;

comment on function public.start_rounds(uuid) is
  'Owner/admin only. Enables rounds on a group and idempotently ensures an active round exists.';

revoke all on function public.start_rounds(uuid) from public, anon;
grant execute on function public.start_rounds(uuid) to authenticated;

create or replace function public.stop_rounds(group_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_role text;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  perform 1 from public.groups g where g.id = stop_rounds.group_id for update;
  if not found then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select gm.role
    into v_role
  from public.group_members gm
  where gm.group_id = stop_rounds.group_id
    and gm.user_id = v_caller_id;

  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  -- Disable future rounds. Any unpicked awaiting-pick round is removed;
  -- an already-open round finishes naturally on its closes_at schedule.
  update public.groups g
  set rounds_enabled = false
  where g.id = stop_rounds.group_id;

  delete from public.rounds r
  where r.group_id = stop_rounds.group_id
    and r.album_id is null;
end;
$$;

comment on function public.stop_rounds(uuid) is
  'Owner/admin only. Disables future rounds, removes any unpicked awaiting-pick round, and lets an already-open round finish naturally on closes_at.';

revoke all on function public.stop_rounds(uuid) from public, anon;
grant execute on function public.stop_rounds(uuid) to authenticated;

create or replace function public.pick_round_album(round_id uuid, album_id uuid)
returns table (
  picked_round_id uuid,
  group_id uuid,
  round_number int,
  picked_album_id uuid,
  opens_at timestamptz,
  closes_at timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_group_id uuid;
  v_round_duration_days smallint;
  v_round record;
  v_now timestamptz := pg_catalog.now();
  v_closes_at timestamptz;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select r.group_id
    into v_group_id
  from public.rounds r
  where r.id = pick_round_album.round_id;

  if v_group_id is null then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  -- Consistent lock order: lock groups row first.
  select g.round_duration_days
    into v_round_duration_days
  from public.groups g
  where g.id = v_group_id
  for update;

  if not exists (
    select 1
    from public.group_members gm
    where gm.group_id = v_group_id
      and gm.user_id = v_caller_id
  ) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  -- Advance first so an expired picker loses their turn before picking.
  perform public._advance_group_rounds_locked(v_group_id);

  select r.*
    into v_round
  from public.rounds r
  where r.id = pick_round_album.round_id
  for update;

  if not found then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  -- Idempotent retry by the same picker for the same album while still open.
  if v_round.album_id is not null then
    if v_round.picker_id = v_caller_id
      and v_round.album_id = pick_round_album.album_id
      and v_round.closes_at > v_now
    then
      return query
        select
          v_round.id,
          v_round.group_id,
          v_round.number,
          v_round.album_id,
          v_round.opens_at,
          v_round.closes_at;
      return;
    end if;

    raise exception 'round_already_picked' using errcode = '23514';
  end if;

  if v_round.picker_id is distinct from v_caller_id then
    raise exception 'not_current_picker' using errcode = '42501';
  end if;

  if v_round.picker_deadline <= v_now then
    raise exception 'picker_deadline_expired' using errcode = '23514';
  end if;

  if not exists (
    select 1
    from public.albums a
    where a.id = pick_round_album.album_id
  ) then
    raise exception 'album_not_found' using errcode = 'P0002';
  end if;

  v_closes_at := v_now + pg_catalog.make_interval(days => v_round_duration_days);

  update public.rounds r
  set
    album_id = pick_round_album.album_id,
    opens_at = v_now,
    closes_at = v_closes_at
  where r.id = v_round.id;

  insert into public.group_albums (group_id, album_id, added_by)
  values (v_group_id, pick_round_album.album_id, v_caller_id)
  on conflict (group_id, album_id) do nothing;

  return query
    select
      v_round.id,
      v_round.group_id,
      v_round.number,
      pick_round_album.album_id,
      v_now,
      v_closes_at;
end;
$$;

comment on function public.pick_round_album(uuid, uuid) is
  'Current picker only, while awaiting pick. Sets album_id, opens_at, closes_at, and ensures album is in group_albums.';

revoke all on function public.pick_round_album(uuid, uuid) from public, anon;
grant execute on function public.pick_round_album(uuid, uuid) to authenticated;

create or replace function public.advance_group_rounds(group_id uuid)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  perform 1 from public.groups g where g.id = advance_group_rounds.group_id for update;
  if not found then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.group_members gm
    where gm.group_id = advance_group_rounds.group_id
      and gm.user_id = v_caller_id
  ) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  return public._advance_group_rounds_locked(advance_group_rounds.group_id);
end;
$$;

comment on function public.advance_group_rounds(uuid) is
  'Members only. Idempotently advances group rounds (creates next round after closes_at, skips expired/departed pickers).';

revoke all on function public.advance_group_rounds(uuid) from public, anon;
grant execute on function public.advance_group_rounds(uuid) to authenticated;

create or replace function public.advance_all_rounds()
returns int
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group_id uuid;
  v_processed int := 0;
begin
  for v_group_id in
    select g.id
    from public.groups g
    where g.rounds_enabled = true
    order by g.id asc
  loop
    perform 1 from public.groups g where g.id = v_group_id for update;
    perform public._advance_group_rounds_locked(v_group_id);
    v_processed := v_processed + 1;
  end loop;

  return v_processed;
end;
$$;

comment on function public.advance_all_rounds() is
  'Scheduler-only function (revoked from clients). Advances all groups with rounds enabled.';

revoke all on function public.advance_all_rounds() from public, anon, authenticated;

-- 8. Blind-safe round participation progress (booleans only, never scores, members only).

create or replace function public.round_progress(round_id uuid)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  avatar_color text,
  rotation_order int,
  has_reviewed boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_group_id uuid;
  v_album_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select r.group_id, r.album_id
    into v_group_id, v_album_id
  from public.rounds r
  where r.id = round_progress.round_id;

  if v_group_id is null or not exists (
    select 1
    from public.group_members gm
    where gm.group_id = v_group_id
      and gm.user_id = v_caller_id
  ) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  return query
    select
      gm.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      p.avatar_color,
      gm.rotation_order,
      (
        v_album_id is not null
        and exists (
          select 1
          from public.reviews rev
          where rev.user_id = gm.user_id
            and rev.album_id = v_album_id
        )
      ) as has_reviewed
    from public.group_members gm
    join public.profiles p
      on p.id = gm.user_id
    where gm.group_id = v_group_id
    order by gm.rotation_order asc, gm.joined_at asc, gm.user_id asc;
end;
$$;

comment on function public.round_progress(uuid) is
  'Members only. Returns per-member boolean participation for a round without ever exposing review scores, bodies, or tags.';

revoke all on function public.round_progress(uuid) from public, anon;
grant execute on function public.round_progress(uuid) to authenticated;

-- 9. Scheduled advancement via pg_cron every 15 minutes.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'advance_all_rounds',
  '*/15 * * * *',
  'select public.advance_all_rounds();'
);

-- Round close early: manual close by picker/admin and automatic 24h cap once all members rate.

-- =============================================================================
-- 1. New columns on public.rounds
-- =============================================================================

alter table public.rounds
  add column if not exists closed_early_by uuid
    constraint rounds_closed_early_by_fkey references public.profiles (id) on delete set null,
  add column if not exists all_rated_at timestamptz;

comment on column public.rounds.closed_early_by is
  'Profile ID of the picker or group owner/admin who manually closed this round early; null if closed on schedule or if the profile was deleted.';

comment on column public.rounds.all_rated_at is
  'Timestamp when all current group members had rated the round album; caps closes_at to at most 24 hours from this moment.';

-- =============================================================================
-- 2. RPC: close_round_early(target_round_id uuid)
-- =============================================================================

create or replace function public.close_round_early(target_round_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_group_id uuid;
  v_round record;
  v_now timestamptz := pg_catalog.now();
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if close_round_early.target_round_id is null then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  select r.group_id
    into v_group_id
  from public.rounds r
  where r.id = close_round_early.target_round_id;

  if v_group_id is null then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  -- Consistent lock order: lock groups row first, then rounds row.
  perform 1
  from public.groups g
  where g.id = v_group_id
  for update;

  if not found then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  select r.*
    into v_round
  from public.rounds r
  where r.id = close_round_early.target_round_id
  for update;

  if not found then
    raise exception 'round_not_found' using errcode = 'P0002';
  end if;

  if not exists (
    select 1
    from public.group_members gm
    where gm.group_id = v_group_id
      and gm.user_id = v_caller_id
  ) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  if v_round.picker_id is distinct from v_caller_id
    and not public.is_group_admin(v_group_id)
  then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if v_round.album_id is null
    or v_round.opens_at is null
    or v_round.closes_at is null
  then
    raise exception 'round_not_open' using errcode = '23514';
  end if;

  if v_round.closes_at <= v_now then
    raise exception 'round_already_closed' using errcode = '23514';
  end if;

  -- Never write a future closes_at and never violate closes_at > opens_at.
  if v_now <= v_round.opens_at then
    raise exception 'round_not_open' using errcode = '23514';
  end if;

  update public.rounds r
  set
    closes_at = v_now,
    closed_early_by = v_caller_id
  where r.id = v_round.id;

  -- Emits deduped round_revealed notifications and creates the next round if rounds_enabled.
  perform public._advance_group_rounds_locked(v_group_id);
end;
$$;

comment on function public.close_round_early(uuid) is
  'Picker or group owner/admin only. Immediately closes an open round (sets closes_at = now() and closed_early_by = auth.uid()), emits round_revealed notifications, and opens the next round in rotation.';

revoke all on function public.close_round_early(uuid) from public, anon;
grant execute on function public.close_round_early(uuid) to authenticated;

-- =============================================================================
-- 3. Automatic 24h cap trigger when the last member rates the round album
-- =============================================================================

create or replace function public.shorten_round_when_all_rated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_round record;
  v_all_rated boolean;
begin
  -- Find open rounds for this album across every group the author belongs to,
  -- ordered deterministically by group_id to preserve consistent lock order.
  for v_round in
    select r.id, r.group_id
    from public.rounds r
    join public.group_members gm
      on gm.group_id = r.group_id
     and gm.user_id = new.user_id
    where r.album_id = new.album_id
      and r.opens_at is not null
      and r.closes_at is not null
      and r.opens_at <= v_now
      and r.closes_at > v_now
      and r.all_rated_at is null
    order by r.group_id asc, r.id asc
  loop
    -- Consistent lock order: lock groups row first, then rounds row.
    perform 1
    from public.groups g
    where g.id = v_round.group_id
    for update;

    perform 1
    from public.rounds r
    where r.id = v_round.id
      and r.album_id = new.album_id
      and r.opens_at is not null
      and r.closes_at is not null
      and r.opens_at <= v_now
      and r.closes_at > v_now
      and r.all_rated_at is null
    for update;

    if not found then
      continue;
    end if;

    select
      exists (
        select 1
        from public.group_members gm
        where gm.group_id = v_round.group_id
      )
      and not exists (
        select 1
        from public.group_members gm
        where gm.group_id = v_round.group_id
          and not exists (
            select 1
            from public.reviews rev
            where rev.user_id = gm.user_id
              and rev.album_id = new.album_id
          )
      )
      into v_all_rated;

    if v_all_rated then
      update public.rounds r
      set
        all_rated_at = v_now,
        closes_at = least(r.closes_at, v_now + interval '24 hours')
      where r.id = v_round.id
        and r.all_rated_at is null;
    end if;
  end loop;

  return new;
end;
$$;

comment on function public.shorten_round_when_all_rated() is
  'AFTER INSERT OR UPDATE trigger on public.reviews. When all current members of a group have rated an open round album, sets all_rated_at = now() and caps closes_at at least(closes_at, now() + 24h).';

revoke all on function public.shorten_round_when_all_rated() from public, anon, authenticated;

drop trigger if exists reviews_shorten_round_when_all_rated on public.reviews;
create trigger reviews_shorten_round_when_all_rated
  after insert or update on public.reviews
  for each row
  execute function public.shorten_round_when_all_rated();

-- =============================================================================
-- 4. Idempotent backfill for already-complete open rounds
-- =============================================================================

update public.rounds r
set
  all_rated_at = pg_catalog.now(),
  closes_at = least(r.closes_at, pg_catalog.now() + interval '24 hours')
where r.album_id is not null
  and r.opens_at is not null
  and r.closes_at is not null
  and r.opens_at <= pg_catalog.now()
  and r.closes_at > pg_catalog.now()
  and r.all_rated_at is null
  and exists (
    select 1
    from public.group_members gm
    where gm.group_id = r.group_id
  )
  and not exists (
    select 1
    from public.group_members gm
    where gm.group_id = r.group_id
      and not exists (
        select 1
        from public.reviews rev
        where rev.user_id = gm.user_id
          and rev.album_id = r.album_id
      )
  );

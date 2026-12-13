-- M5 fix: avoid PL/pgSQL OUT-variable vs ON CONFLICT column ambiguity in pick_round_album().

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
  on conflict on constraint group_albums_pkey do nothing;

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

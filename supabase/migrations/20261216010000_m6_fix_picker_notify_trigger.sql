-- M6 fix: emit your_turn_to_pick only when a round is created or assigned to a new picker,
-- not on deadline-only updates for the same picker.

create or replace function public.notify_on_round_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group_name text;
  v_album record;
  v_picker_name text;
  v_dedupe_key text;
begin
  select g.name
    into v_group_name
  from public.groups g
  where g.id = new.group_id;

  if v_group_name is null then
    return new;
  end if;

  -- Case A: Awaiting pick -> notify the assigned picker (new round or reassigned after skip).
  if new.album_id is null
    and new.picker_id is not null
    and (
      tg_op = 'INSERT'
      or new.picker_id is distinct from old.picker_id
    )
  then
    if exists (
      select 1
      from public.group_members gm
      where gm.group_id = new.group_id
        and gm.user_id = new.picker_id
    ) then
      v_dedupe_key := 'round:' || new.id::text
        || ':picker:' || new.picker_id::text
        || ':deadline:' || pg_catalog.floor(extract(epoch from new.picker_deadline))::bigint::text;

      insert into public.notifications (user_id, kind, payload, dedupe_key)
      values (
        new.picker_id,
        'your_turn_to_pick',
        pg_catalog.jsonb_build_object(
          'round_id', new.id,
          'round_number', new.number,
          'group_id', new.group_id,
          'group_name', v_group_name,
          'picker_deadline', new.picker_deadline
        ),
        v_dedupe_key
      )
      on conflict on constraint notifications_user_kind_dedupe_key do nothing;
    end if;

    return new;
  end if;

  -- Case B: Album picked -> notify all current members except the picker.
  -- On INSERT, only notify when the round is still open (so historical seed rounds stay silent).
  if new.album_id is not null
    and (
      (tg_op = 'UPDATE' and old.album_id is null)
      or (tg_op = 'INSERT' and new.closes_at is not null and new.closes_at > pg_catalog.now())
    )
  then
    select a.id, a.title, a.artist
      into v_album
    from public.albums a
    where a.id = new.album_id;

    if not found then
      return new;
    end if;

    if new.picker_id is not null then
      select p.display_name
        into v_picker_name
      from public.profiles p
      where p.id = new.picker_id;
    end if;

    insert into public.notifications (user_id, kind, payload, dedupe_key)
    select
      gm.user_id,
      'round_opened',
      pg_catalog.jsonb_build_object(
        'round_id', new.id,
        'round_number', new.number,
        'group_id', new.group_id,
        'group_name', v_group_name,
        'album_id', v_album.id,
        'album_title', v_album.title,
        'album_artist', v_album.artist,
        'picker_id', new.picker_id,
        'picker_display_name', v_picker_name
      ),
      'round:' || new.id::text
    from public.group_members gm
    where gm.group_id = new.group_id
      and gm.user_id is distinct from new.picker_id
    on conflict on constraint notifications_user_kind_dedupe_key do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_on_round_change() from public, anon, authenticated;

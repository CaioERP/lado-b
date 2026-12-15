-- Round 24h cap also applies when the picked album was already rated by every member.
--
-- 20261226000000_round_close_early.sql caps closes_at only from the reviews trigger, i.e. when a
-- member publishes the last missing rating. If the picker chooses an album that every current
-- member had already rated before the pick, no review is written afterwards and the round would
-- run its full duration. This BEFORE UPDATE trigger applies the same rule at pick time.

create or replace function public.mark_round_all_rated_on_pick()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
begin
  if old.album_id is not null
    or new.album_id is null
    or new.opens_at is null
    or new.closes_at is null
    or new.all_rated_at is not null
  then
    return new;
  end if;

  if exists (
    select 1
    from public.group_members gm
    where gm.group_id = new.group_id
  )
  and not exists (
    select 1
    from public.group_members gm
    where gm.group_id = new.group_id
      and not exists (
        select 1
        from public.reviews rev
        where rev.user_id = gm.user_id
          and rev.album_id = new.album_id
      )
  ) then
    new.all_rated_at := v_now;
    new.closes_at := least(new.closes_at, v_now + interval '24 hours');
  end if;

  return new;
end;
$$;

comment on function public.mark_round_all_rated_on_pick() is
  'BEFORE UPDATE trigger on public.rounds. When an album is picked (album_id null -> set) and every current group member already rated it, sets all_rated_at = now() and caps closes_at at least(closes_at, now() + 24h).';

revoke all on function public.mark_round_all_rated_on_pick() from public, anon, authenticated;

drop trigger if exists rounds_mark_all_rated_on_pick on public.rounds;
create trigger rounds_mark_all_rated_on_pick
  before update of album_id on public.rounds
  for each row
  execute function public.mark_round_all_rated_on_pick();

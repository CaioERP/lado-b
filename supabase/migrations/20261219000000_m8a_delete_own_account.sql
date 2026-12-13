-- M8a: self-service account deletion cleanup (SECURITY DEFINER, strictly scoped to auth.uid()).
--
-- Semantics for delete_own_account():
--   1. Requires an authenticated caller (auth.uid() IS NOT NULL); takes no target user argument so a
--      caller can never delete another user.
--   2. Acquires locks in the same order used by M3/M5 (profiles -> groups -> rounds) to avoid deadlocks.
--   3. Removes auth.uid() from every group they belong to:
--      - If they owned a multi-member group, ownership transfers to the oldest remaining member
--        (joined_at ASC, user_id ASC), updating both group_members.role and groups.owner_id.
--      - If they were the sole member of a group they owned, the group is deleted (cascading its
--        invites, group_albums, rounds, group comments, and group reactions).
--      - If a surviving group has an awaiting-pick round (album_id IS NULL) assigned to auth.uid(),
--        immediately advances the round via _advance_group_rounds_locked() to the next active member
--        in rotation with a fresh deadline.
--   4. Removes stale notifications in other users' inboxes referencing auth.uid() as actor or review
--      author, and strips picker metadata from round_opened notifications.
--   5. Deletes public.profiles for auth.uid(), which:
--      - CASCADES: reviews (+ review_tags, and comments/reactions on those reviews), authored comments,
--        authored reactions, follows (both follower and followee), profile_top_albums, own listen_queue,
--        and own notifications.
--      - SETS NULL: group_invites.created_by, group_albums.added_by, other users' listen_queue.recommended_by,
--        and rounds.picker_id on open/closed rounds (preserving album_id, opens_at, closes_at, and
--        picker_rotation_order so open rounds finish normally and rotation continues cleanly).
--   6. The server action then deletes the auth.users row via the server-only admin client.

create or replace function public.delete_own_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_group record;
  v_new_owner_id uuid;
  v_is_owner boolean;
  v_group_deleted boolean;
  v_was_awaiting_picker boolean;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  -- Consistent lock ordering (profiles -> groups -> rounds) prevents deadlocks with M3/M5 RPCs.
  perform 1 from public.profiles p where p.id = v_user_id for update;
  if not found then
    return;
  end if;

  for v_group in
    select g.id, g.owner_id
    from public.groups g
    where g.owner_id = v_user_id
       or exists (
         select 1
         from public.group_members gm
         where gm.group_id = g.id
           and gm.user_id = v_user_id
       )
    order by g.id asc
    for update
  loop
    v_group_deleted := false;

    select (
      v_group.owner_id = v_user_id
      or exists (
        select 1
        from public.group_members gm
        where gm.group_id = v_group.id
          and gm.user_id = v_user_id
          and gm.role = 'owner'
      )
    ) into v_is_owner;

    select exists (
      select 1
      from public.rounds r
      where r.group_id = v_group.id
        and r.album_id is null
        and r.picker_id = v_user_id
    ) into v_was_awaiting_picker;

    delete from public.group_members gm
    where gm.group_id = v_group.id
      and gm.user_id = v_user_id;

    if v_is_owner then
      select gm.user_id
        into v_new_owner_id
      from public.group_members gm
      where gm.group_id = v_group.id
      order by gm.joined_at asc, gm.user_id asc
      limit 1;

      if v_new_owner_id is not null then
        update public.group_members gm
        set role = 'owner'
        where gm.group_id = v_group.id
          and gm.user_id = v_new_owner_id;

        update public.groups g
        set owner_id = v_new_owner_id
        where g.id = v_group.id;
      else
        delete from public.groups g
        where g.id = v_group.id;
        v_group_deleted := true;
      end if;
    end if;

    if not v_group_deleted and v_was_awaiting_picker then
      perform public._advance_group_rounds_locked(v_group.id);
    end if;
  end loop;

  -- Clean up stale references in other users' notification inboxes.
  delete from public.notifications n
  where n.user_id <> v_user_id
    and (
      n.payload->>'actor_id' = v_user_id::text
      or n.payload->>'review_author_id' = v_user_id::text
    );

  update public.notifications n
  set payload = n.payload - 'picker_id' - 'picker_display_name'
  where n.user_id <> v_user_id
    and n.kind = 'round_opened'
    and n.payload->>'picker_id' = v_user_id::text;

  -- Delete the user's profile row; FK cascades and SET NULLs complete public-schema cleanup.
  delete from public.profiles p
  where p.id = v_user_id;
end;
$$;

comment on function public.delete_own_account() is
  'Safely cleans up and deletes public-schema data for auth.uid(): transfers multi-member group ownership, deletes sole-member groups, advances awaiting-pick rounds where auth.uid() was picker, cleans stale notification references, and deletes the profile row.';

revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

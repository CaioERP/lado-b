-- M3: private groups, memberships, invite tokens, group albums,
-- SECURITY DEFINER helpers/mutations, RLS policies, and per-group album stats view.
-- See docs/ROADMAP.md section 6.

create extension if not exists pgcrypto with schema extensions;

-- 1. Core tables.

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  round_duration_days smallint not null default 7,
  picker_timeout_hours smallint not null default 48,
  created_at timestamptz not null default now(),
  constraint groups_name_length_check check (
    char_length(pg_catalog.btrim(name)) between 1 and 40
    and char_length(name) <= 40
  ),
  constraint groups_round_duration_days_check check (round_duration_days between 1 and 30),
  constraint groups_picker_timeout_hours_check check (picker_timeout_hours between 12 and 168)
);

comment on table public.groups is 'Private friend groups. Visible only to members; created via create_group().';

create index groups_owner_id_idx on public.groups (owner_id);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),
  rotation_order int not null,
  primary key (group_id, user_id),
  constraint group_members_role_check check (role in ('owner', 'admin', 'member')),
  constraint group_members_rotation_order_positive_check check (rotation_order >= 1)
);

comment on table public.group_members is 'Group membership and role assignments. Mutated only via SECURITY DEFINER functions.';

create unique index group_members_one_owner_per_group_idx
  on public.group_members (group_id)
  where role = 'owner';

create index group_members_user_id_idx on public.group_members (user_id);
create index group_members_group_joined_at_idx on public.group_members (group_id, joined_at asc, user_id asc);
create index group_members_group_rotation_idx on public.group_members (group_id, rotation_order asc);

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  token text not null unique default pg_catalog.translate(
    pg_catalog.encode(extensions.gen_random_bytes(18), 'base64'),
    '+/=',
    '-_'
  ),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  max_uses smallint not null default 20,
  uses smallint not null default 0,
  revoked_at timestamptz,
  constraint group_invites_token_length_check check (char_length(token) >= 22),
  constraint group_invites_max_uses_check check (max_uses between 1 and 100),
  constraint group_invites_uses_check check (uses >= 0 and uses <= max_uses),
  constraint group_invites_expires_after_created_check check (expires_at > created_at)
);

comment on table public.group_invites is 'Unguessable invite tokens (>= 128 bits). Managed by group owner/admins.';

create index group_invites_group_id_created_at_idx
  on public.group_invites (group_id, created_at desc);

create table public.group_albums (
  group_id uuid not null references public.groups (id) on delete cascade,
  album_id uuid not null references public.albums (id) on delete cascade,
  added_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  note text,
  primary key (group_id, album_id),
  constraint group_albums_note_length_check check (note is null or char_length(note) <= 280)
);

comment on table public.group_albums is 'Albums shared inside a private group.';

create index group_albums_group_added_at_idx on public.group_albums (group_id, added_at desc);
create index group_albums_album_id_idx on public.group_albums (album_id);

-- 2. Race-safe membership limits trigger (max 20 members/group, max 10 groups/user).
-- Lock ordering is consistently profiles -> groups to prevent deadlocks.

create or replace function public.enforce_group_membership_limits()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_groups int;
  v_group_members int;
begin
  perform 1 from public.profiles p where p.id = new.user_id for update;
  perform 1 from public.groups g where g.id = new.group_id for update;

  select count(*)::int
    into v_user_groups
  from public.group_members gm
  where gm.user_id = new.user_id;

  if v_user_groups >= 10 then
    raise exception 'user_group_limit_reached' using errcode = '23514';
  end if;

  select count(*)::int
    into v_group_members
  from public.group_members gm
  where gm.group_id = new.group_id;

  if v_group_members >= 20 then
    raise exception 'group_full' using errcode = '23514';
  end if;

  if new.rotation_order is null then
    select coalesce(max(gm.rotation_order), 0) + 1
      into new.rotation_order
    from public.group_members gm
    where gm.group_id = new.group_id;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_group_membership_limits() from public, anon, authenticated;

create trigger group_members_enforce_limits
  before insert on public.group_members
  for each row
  execute function public.enforce_group_membership_limits();

-- 3. SECURITY DEFINER RLS helpers (avoid recursive RLS on group_members).

create or replace function public.is_group_member(group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.group_members gm
      where gm.group_id = is_group_member.group_id
        and gm.user_id = (select auth.uid())
    );
$$;

revoke all on function public.is_group_member(uuid) from public, anon;
grant execute on function public.is_group_member(uuid) to authenticated;

create or replace function public.is_group_admin(group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.group_members gm
      where gm.group_id = is_group_admin.group_id
        and gm.user_id = (select auth.uid())
        and gm.role in ('owner', 'admin')
    );
$$;

revoke all on function public.is_group_admin(uuid) from public, anon;
grant execute on function public.is_group_admin(uuid) to authenticated;

create or replace function public.is_group_owner(group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.group_members gm
      where gm.group_id = is_group_owner.group_id
        and gm.user_id = (select auth.uid())
        and gm.role = 'owner'
    );
$$;

revoke all on function public.is_group_owner(uuid) from public, anon;
grant execute on function public.is_group_owner(uuid) to authenticated;

-- 4. SECURITY DEFINER group lifecycle and invite RPC functions.

create or replace function public.create_group(name text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_clean_name text;
  v_group_id uuid;
  v_user_groups int;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  v_clean_name := pg_catalog.btrim(coalesce(create_group.name, ''));
  if char_length(v_clean_name) < 1 or char_length(v_clean_name) > 40 then
    raise exception 'invalid_group_name' using errcode = '22023';
  end if;

  -- Lock profile row to serialize against concurrent group creations/joins.
  perform 1 from public.profiles p where p.id = v_user_id for update;

  select count(*)::int
    into v_user_groups
  from public.group_members gm
  where gm.user_id = v_user_id;

  if v_user_groups >= 10 then
    raise exception 'user_group_limit_reached' using errcode = '23514';
  end if;

  insert into public.groups (name, owner_id)
  values (v_clean_name, v_user_id)
  returning id into v_group_id;

  insert into public.group_members (group_id, user_id, role, rotation_order)
  values (v_group_id, v_user_id, 'owner', 1);

  return v_group_id;
end;
$$;

comment on function public.create_group(text) is 'Atomically creates a group and its owner membership row for auth.uid().';

revoke all on function public.create_group(text) from public, anon;
grant execute on function public.create_group(text) to authenticated;

create or replace function public.preview_invite(token text)
returns table (
  group_name text,
  member_count int,
  inviter_display_name text,
  inviter_avatar_url text,
  inviter_avatar_color text,
  is_valid boolean,
  invalid_reason text,
  already_member boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_clean_token text;
  v_invite record;
  v_member_count int;
  v_already_member boolean;
  v_reason text;
begin
  v_caller_id := auth.uid();
  v_clean_token := pg_catalog.btrim(coalesce(preview_invite.token, ''));

  if v_clean_token = '' then
    return query
      select
        null::text,
        null::int,
        null::text,
        null::text,
        null::text,
        false,
        'not_found'::text,
        false;
    return;
  end if;

  select
    gi.group_id,
    gi.expires_at,
    gi.max_uses,
    gi.uses,
    gi.revoked_at,
    g.name as g_name,
    coalesce(p.display_name, 'Um membro') as inviter_name,
    p.avatar_url as inviter_avatar,
    coalesce(p.avatar_color, '#B9A6FF') as inviter_color
    into v_invite
  from public.group_invites gi
  join public.groups g on g.id = gi.group_id
  left join public.profiles p on p.id = gi.created_by
  where gi.token = v_clean_token;

  if not found then
    return query
      select
        null::text,
        null::int,
        null::text,
        null::text,
        null::text,
        false,
        'not_found'::text,
        false;
    return;
  end if;

  select count(*)::int
    into v_member_count
  from public.group_members gm
  where gm.group_id = v_invite.group_id;

  if v_caller_id is null then
    v_already_member := false;
  else
    select exists (
      select 1
      from public.group_members gm
      where gm.group_id = v_invite.group_id
        and gm.user_id = v_caller_id
    ) into v_already_member;
  end if;

  if v_invite.revoked_at is not null then
    v_reason := 'revoked';
  elsif v_invite.expires_at <= pg_catalog.now() then
    v_reason := 'expired';
  elsif v_invite.uses >= v_invite.max_uses then
    v_reason := 'max_uses_reached';
  elsif v_member_count >= 20 then
    v_reason := 'group_full';
  else
    v_reason := null;
  end if;

  return query
    select
      v_invite.g_name,
      v_member_count,
      v_invite.inviter_name,
      v_invite.inviter_avatar,
      v_invite.inviter_color,
      (v_reason is null),
      v_reason,
      v_already_member;
end;
$$;

comment on function public.preview_invite(text) is 'Safe public preview for invite links. Returns minimal display metadata and validity only.';

revoke all on function public.preview_invite(text) from public;
grant execute on function public.preview_invite(text) to anon, authenticated;

create or replace function public.accept_invite(token text)
returns table (
  group_id uuid,
  already_member boolean,
  error_code text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_clean_token text;
  v_invite_id uuid;
  v_group_id uuid;
  v_revoked_at timestamptz;
  v_expires_at timestamptz;
  v_uses smallint;
  v_max_uses smallint;
  v_member_count int;
  v_user_groups int;
  v_next_rotation int;
  v_updated_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  v_clean_token := pg_catalog.btrim(coalesce(accept_invite.token, ''));
  if v_clean_token = '' then
    return query select null::uuid, false, 'not_found'::text;
    return;
  end if;

  -- Lock profile first (consistent lock order: profiles -> groups -> group_invites).
  perform 1 from public.profiles p where p.id = v_user_id for update;

  select gi.id, gi.group_id
    into v_invite_id, v_group_id
  from public.group_invites gi
  where gi.token = v_clean_token;

  if v_invite_id is null then
    return query select null::uuid, false, 'not_found'::text;
    return;
  end if;

  -- Lock group row to serialize member count and rotation assignment.
  perform 1 from public.groups g where g.id = v_group_id for update;

  -- Idempotent if caller is already a member: consume no use.
  if exists (
    select 1
    from public.group_members gm
    where gm.group_id = v_group_id
      and gm.user_id = v_user_id
  ) then
    return query select v_group_id, true, null::text;
    return;
  end if;

  -- Lock and validate invite state before checking limits.
  select gi.revoked_at, gi.expires_at, gi.uses, gi.max_uses
    into v_revoked_at, v_expires_at, v_uses, v_max_uses
  from public.group_invites gi
  where gi.id = v_invite_id
  for update;

  if v_revoked_at is not null then
    return query select null::uuid, false, 'revoked'::text;
    return;
  end if;

  if v_expires_at <= pg_catalog.now() then
    return query select null::uuid, false, 'expired'::text;
    return;
  end if;

  if v_uses >= v_max_uses then
    return query select null::uuid, false, 'max_uses_reached'::text;
    return;
  end if;

  -- Check group member limit (< 20).
  select count(*)::int
    into v_member_count
  from public.group_members gm
  where gm.group_id = v_group_id;

  if v_member_count >= 20 then
    return query select null::uuid, false, 'group_full'::text;
    return;
  end if;

  -- Check user group limit (< 10).
  select count(*)::int
    into v_user_groups
  from public.group_members gm
  where gm.user_id = v_user_id;

  if v_user_groups >= 10 then
    return query select null::uuid, false, 'user_group_limit_reached'::text;
    return;
  end if;

  -- Atomic conditional increment.
  update public.group_invites gi
  set uses = gi.uses + 1
  where gi.id = v_invite_id
    and gi.uses < gi.max_uses
    and gi.expires_at > pg_catalog.now()
    and gi.revoked_at is null
  returning gi.id into v_updated_id;

  if v_updated_id is null then
    select gi.revoked_at, gi.expires_at
      into v_revoked_at, v_expires_at
    from public.group_invites gi
    where gi.id = v_invite_id;

    if v_revoked_at is not null then
      return query select null::uuid, false, 'revoked'::text;
    elsif v_expires_at <= pg_catalog.now() then
      return query select null::uuid, false, 'expired'::text;
    else
      return query select null::uuid, false, 'max_uses_reached'::text;
    end if;
    return;
  end if;

  select coalesce(max(gm.rotation_order), 0) + 1
    into v_next_rotation
  from public.group_members gm
  where gm.group_id = v_group_id;

  insert into public.group_members (group_id, user_id, role, rotation_order)
  values (v_group_id, v_user_id, 'member', v_next_rotation);

  return query select v_group_id, false, null::text;
end;
$$;

comment on function public.accept_invite(text) is 'Atomically accepts an invite for auth.uid(), enforcing expiry, revocation, uses, and group/user limits.';

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

create or replace function public.leave_group(group_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_role text;
  v_new_owner_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  perform 1 from public.groups g where g.id = leave_group.group_id for update;

  select gm.role
    into v_role
  from public.group_members gm
  where gm.group_id = leave_group.group_id
    and gm.user_id = v_user_id;

  if v_role is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  delete from public.group_members gm
  where gm.group_id = leave_group.group_id
    and gm.user_id = v_user_id;

  if v_role = 'owner' then
    select gm.user_id
      into v_new_owner_id
    from public.group_members gm
    where gm.group_id = leave_group.group_id
    order by gm.joined_at asc, gm.user_id asc
    limit 1;

    if v_new_owner_id is not null then
      update public.group_members gm
      set role = 'owner'
      where gm.group_id = leave_group.group_id
        and gm.user_id = v_new_owner_id;

      update public.groups g
      set owner_id = v_new_owner_id
      where g.id = leave_group.group_id;

      return false;
    else
      delete from public.groups g
      where g.id = leave_group.group_id;

      return true;
    end if;
  end if;

  return false;
end;
$$;

comment on function public.leave_group(uuid) is 'Removes auth.uid() from the group. Transfers ownership to oldest remaining member or deletes the group if empty.';

revoke all on function public.leave_group(uuid) from public, anon;
grant execute on function public.leave_group(uuid) to authenticated;

create or replace function public.remove_member(group_id uuid, user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_target_role text;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if remove_member.user_id = v_caller_id then
    raise exception 'cannot_remove_self' using errcode = '22023';
  end if;

  perform 1 from public.groups g where g.id = remove_member.group_id for update;

  select gm.role
    into v_caller_role
  from public.group_members gm
  where gm.group_id = remove_member.group_id
    and gm.user_id = v_caller_id;

  if v_caller_role not in ('owner', 'admin') then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  select gm.role
    into v_target_role
  from public.group_members gm
  where gm.group_id = remove_member.group_id
    and gm.user_id = remove_member.user_id;

  if v_target_role is null then
    raise exception 'target_not_member' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'cannot_remove_owner' using errcode = '42501';
  end if;

  if v_caller_role = 'admin' and v_target_role <> 'member' then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  delete from public.group_members gm
  where gm.group_id = remove_member.group_id
    and gm.user_id = remove_member.user_id;
end;
$$;

comment on function public.remove_member(uuid, uuid) is 'Removes a member from a group. Owners can remove admins/members; admins can remove regular members only.';

revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

create or replace function public.transfer_ownership(group_id uuid, new_owner_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_target_exists boolean;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  perform 1 from public.groups g where g.id = transfer_ownership.group_id for update;

  select gm.role
    into v_caller_role
  from public.group_members gm
  where gm.group_id = transfer_ownership.group_id
    and gm.user_id = v_caller_id;

  if v_caller_role <> 'owner' then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if transfer_ownership.new_owner_id = v_caller_id then
    raise exception 'already_owner' using errcode = '22023';
  end if;

  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = transfer_ownership.group_id
      and gm.user_id = transfer_ownership.new_owner_id
  ) into v_target_exists;

  if not v_target_exists then
    raise exception 'target_not_member' using errcode = 'P0002';
  end if;

  -- Demote old owner first to satisfy the partial unique index on (group_id) where role = 'owner'.
  update public.group_members gm
  set role = 'admin'
  where gm.group_id = transfer_ownership.group_id
    and gm.user_id = v_caller_id;

  update public.group_members gm
  set role = 'owner'
  where gm.group_id = transfer_ownership.group_id
    and gm.user_id = transfer_ownership.new_owner_id;

  update public.groups g
  set owner_id = transfer_ownership.new_owner_id
  where g.id = transfer_ownership.group_id;
end;
$$;

comment on function public.transfer_ownership(uuid, uuid) is 'Transfers group ownership from auth.uid() to another member; old owner becomes admin.';

revoke all on function public.transfer_ownership(uuid, uuid) from public, anon;
grant execute on function public.transfer_ownership(uuid, uuid) to authenticated;

create or replace function public.set_member_role(group_id uuid, user_id uuid, role text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_caller_role text;
  v_target_role text;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if set_member_role.role not in ('admin', 'member') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;

  perform 1 from public.groups g where g.id = set_member_role.group_id for update;

  select gm.role
    into v_caller_role
  from public.group_members gm
  where gm.group_id = set_member_role.group_id
    and gm.user_id = v_caller_id;

  if v_caller_role <> 'owner' then
    raise exception 'not_authorized' using errcode = '42501';
  end if;

  if set_member_role.user_id = v_caller_id then
    raise exception 'cannot_change_owner_role' using errcode = '22023';
  end if;

  select gm.role
    into v_target_role
  from public.group_members gm
  where gm.group_id = set_member_role.group_id
    and gm.user_id = set_member_role.user_id;

  if v_target_role is null then
    raise exception 'target_not_member' using errcode = 'P0002';
  end if;

  if v_target_role = 'owner' then
    raise exception 'cannot_change_owner_role' using errcode = '22023';
  end if;

  update public.group_members gm
  set role = set_member_role.role
  where gm.group_id = set_member_role.group_id
    and gm.user_id = set_member_role.user_id;
end;
$$;

comment on function public.set_member_role(uuid, uuid, text) is 'Owner-only toggle between admin and member roles.';

revoke all on function public.set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;

-- 5. Row Level Security and explicit grants (nothing for anon except preview_invite).

-- groups: no direct INSERT; owner/admin can update settings columns only; owner can delete.
alter table public.groups enable row level security;
revoke all on table public.groups from anon, authenticated;
grant select, delete on table public.groups to authenticated;
grant update (name, round_duration_days, picker_timeout_hours) on table public.groups to authenticated;

create policy "Groups are viewable by members"
  on public.groups
  for select
  to authenticated
  using (public.is_group_member(id));

create policy "Group settings are updatable by owner and admins"
  on public.groups
  for update
  to authenticated
  using (public.is_group_admin(id))
  with check (public.is_group_admin(id));

create policy "Groups are deletable by owner"
  on public.groups
  for delete
  to authenticated
  using (public.is_group_owner(id));

-- group_members: read-only for members; all writes go through SECURITY DEFINER functions.
alter table public.group_members enable row level security;
revoke all on table public.group_members from anon, authenticated;
grant select on table public.group_members to authenticated;

create policy "Group members are viewable by group members"
  on public.group_members
  for select
  to authenticated
  using (public.is_group_member(group_id));

-- group_invites: owner/admin only; token is always generated by DB default; only revoked_at can be updated.
alter table public.group_invites enable row level security;
revoke all on table public.group_invites from anon, authenticated;
grant select on table public.group_invites to authenticated;
grant insert (group_id, created_by, expires_at, max_uses) on table public.group_invites to authenticated;
grant update (revoked_at) on table public.group_invites to authenticated;

create policy "Group invites are viewable by owner and admins"
  on public.group_invites
  for select
  to authenticated
  using (public.is_group_admin(group_id));

create policy "Group invites are creatable by owner and admins"
  on public.group_invites
  for insert
  to authenticated
  with check (
    public.is_group_admin(group_id)
    and created_by = (select auth.uid())
  );

create policy "Group invites are revocable by owner and admins"
  on public.group_invites
  for update
  to authenticated
  using (public.is_group_admin(group_id))
  with check (public.is_group_admin(group_id));

-- group_albums: visible to members; added by any member; removed by adder or owner/admin.
alter table public.group_albums enable row level security;
revoke all on table public.group_albums from anon, authenticated;
grant select, insert, delete on table public.group_albums to authenticated;

create policy "Group albums are viewable by group members"
  on public.group_albums
  for select
  to authenticated
  using (public.is_group_member(group_id));

create policy "Group members can add albums"
  on public.group_albums
  for insert
  to authenticated
  with check (
    public.is_group_member(group_id)
    and added_by = (select auth.uid())
  );

create policy "Album adder or group admins can remove group albums"
  on public.group_albums
  for delete
  to authenticated
  using (
    public.is_group_member(group_id)
    and (
      added_by = (select auth.uid())
      or public.is_group_admin(group_id)
    )
  );

-- 6. Per-group album stats view (security_invoker = true so reviews RLS and review_visible_to apply).

create or replace view public.group_album_stats
with (security_invoker = true) as
select
  ga.group_id,
  ga.album_id,
  ga.added_by,
  ga.added_at,
  ga.note,
  a.deezer_id,
  a.title,
  a.artist,
  a.year,
  a.cover_url,
  adder.username::text as added_by_username,
  adder.display_name as added_by_display_name,
  (
    select count(*)::int
    from public.group_members gm_count
    where gm_count.group_id = ga.group_id
  ) as member_count,
  count(r.id)::int as rated_count,
  case
    when count(r.id) >= 2 then round(avg(r.score)::numeric, 2)::numeric(4, 2)
    else null
  end as average_score,
  max(
    case
      when r.user_id = (select auth.uid()) then r.score
      else null
    end
  ) as viewer_score
from public.group_albums ga
join public.albums a
  on a.id = ga.album_id
left join public.profiles adder
  on adder.id = ga.added_by
left join public.group_members gm
  on gm.group_id = ga.group_id
left join public.reviews r
  on r.album_id = ga.album_id
  and r.user_id = gm.user_id
group by
  ga.group_id,
  ga.album_id,
  ga.added_by,
  ga.added_at,
  ga.note,
  a.deezer_id,
  a.title,
  a.artist,
  a.year,
  a.cover_url,
  adder.username,
  adder.display_name;

comment on view public.group_album_stats is 'Per-group album progress, viewer score, and group average (>= 2 ratings), respecting review_visible_to().';

revoke all on table public.group_album_stats from anon;
grant select on table public.group_album_stats to authenticated;

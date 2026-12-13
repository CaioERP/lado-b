-- M6: group-scoped comments and reactions, blind-safe in-app notifications,
-- round reminder scheduling, and group/round polêmica functions.
-- See docs/ROADMAP.md sections 2, 6, and 7.

-- =============================================================================
-- 1. Group-scoped comments on reviews
-- =============================================================================

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint comments_body_length_check check (
    char_length(pg_catalog.btrim(body)) >= 1
    and char_length(body) <= 1000
  )
);

comment on table public.comments is
  'Group-scoped comments on reviews. Invisible outside the group and hidden whenever the parent review is hidden by review_visible_to().';

create index comments_group_review_created_idx
  on public.comments (group_id, review_id, created_at asc, id asc);

create index comments_review_id_idx
  on public.comments (review_id);

create index comments_user_id_idx
  on public.comments (user_id);

create or replace function public.comments_set_edited_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.edited_at = pg_catalog.now();
  return new;
end;
$$;

revoke all on function public.comments_set_edited_at() from public, anon, authenticated;

create trigger comments_set_edited_at_trigger
  before update on public.comments
  for each row
  execute function public.comments_set_edited_at();

alter table public.comments enable row level security;
revoke all on table public.comments from anon, authenticated;
grant select, insert, delete on table public.comments to authenticated;
grant update (body) on table public.comments to authenticated;

create policy "Comments are viewable by group members when parent review is visible"
  on public.comments
  for select
  to authenticated
  using (
    public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      where r.id = comments.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Group members can comment on visible member reviews"
  on public.comments
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      join public.group_members gm_author
        on gm_author.group_id = comments.group_id
        and gm_author.user_id = r.user_id
      where r.id = comments.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Comment authors can edit own comments in their group"
  on public.comments
  for update
  to authenticated
  using (
    user_id = (select auth.uid())
    and public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      where r.id = comments.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  )
  with check (
    user_id = (select auth.uid())
    and public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      where r.id = comments.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Comment authors or group admins can delete comments"
  on public.comments
  for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      public.is_group_admin(group_id)
      and exists (
        select 1
        from public.reviews r
        where r.id = comments.review_id
          and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
      )
    )
  );

-- =============================================================================
-- 2. Group-scoped reactions on reviews
-- =============================================================================

create table public.reactions (
  review_id uuid not null references public.reviews (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (review_id, group_id, user_id, kind),
  constraint reactions_kind_check check (
    kind in ('fogo', 'coracao', 'risada', 'concordo', 'discordo')
  )
);

comment on table public.reactions is
  'Group-scoped toggle reactions on reviews. Allowed kinds mirror REACTION_KINDS in TypeScript.';

create index reactions_group_review_idx
  on public.reactions (group_id, review_id);

create index reactions_user_id_idx
  on public.reactions (user_id);

alter table public.reactions enable row level security;
revoke all on table public.reactions from anon, authenticated;
grant select, insert, delete on table public.reactions to authenticated;

create policy "Reactions are viewable by group members when parent review is visible"
  on public.reactions
  for select
  to authenticated
  using (
    public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      where r.id = reactions.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Group members can react to visible member reviews"
  on public.reactions
  for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_group_member(group_id)
    and exists (
      select 1
      from public.reviews r
      join public.group_members gm_author
        on gm_author.group_id = reactions.group_id
        and gm_author.user_id = r.user_id
      where r.id = reactions.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Users can remove own reactions"
  on public.reactions
  for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- =============================================================================
-- 3. In-app notifications (owner reads and updates read_at only; no client inserts)
-- =============================================================================

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  dedupe_key text not null,
  constraint notifications_kind_check check (
    kind in (
      'round_opened',
      'your_turn_to_pick',
      'pick_deadline_soon',
      'round_closing_soon',
      'round_revealed',
      'new_follower',
      'reaction',
      'comment'
    )
  ),
  constraint notifications_dedupe_key_not_empty_check check (
    char_length(pg_catalog.btrim(dedupe_key)) >= 1
  ),
  constraint notifications_user_kind_dedupe_key unique (user_id, kind, dedupe_key)
);

comment on table public.notifications is
  'Blind-safe in-app notifications generated exclusively by server triggers and scheduled jobs. Payloads carry IDs and display names only — never scores, review bodies, or tags.';

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc, id desc);

create index notifications_user_unread_idx
  on public.notifications (user_id)
  where read_at is null;

alter table public.notifications enable row level security;
revoke all on table public.notifications from anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;

create policy "Users can view own notifications"
  on public.notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can mark own notifications read"
  on public.notifications
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- =============================================================================
-- 4. Internal blind-visibility helper for SECURITY DEFINER triggers
-- =============================================================================

create or replace function public._is_review_visible_to_internal(
  p_author_id uuid,
  p_album_id uuid,
  p_reader_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_author_id is null or p_album_id is null or p_reader_id is null then false
    when p_reader_id = p_author_id then true
    when not exists (
      select 1
      from public.rounds rnd
      join public.group_members gm_author
        on gm_author.group_id = rnd.group_id
        and gm_author.user_id = p_author_id
      join public.group_members gm_reader
        on gm_reader.group_id = rnd.group_id
        and gm_reader.user_id = p_reader_id
      where rnd.album_id = p_album_id
        and rnd.opens_at is not null
        and rnd.closes_at is not null
        and rnd.opens_at <= pg_catalog.now()
        and pg_catalog.now() < rnd.closes_at
    ) then true
    else exists (
      select 1
      from public.reviews reader_rev
      where reader_rev.user_id = p_reader_id
        and reader_rev.album_id = p_album_id
    )
  end;
$$;

revoke all on function public._is_review_visible_to_internal(uuid, uuid, uuid) from public, anon, authenticated;

-- =============================================================================
-- 5. Notification triggers (follows, reactions, comments, rounds)
-- =============================================================================

-- 5a. New follower notification
create or replace function public.notify_on_follow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor record;
begin
  if new.follower_id = new.followee_id then
    return new;
  end if;

  select p.username::text as username, p.display_name
    into v_actor
  from public.profiles p
  where p.id = new.follower_id;

  if not found then
    return new;
  end if;

  insert into public.notifications (user_id, kind, payload, dedupe_key)
  values (
    new.followee_id,
    'new_follower',
    pg_catalog.jsonb_build_object(
      'actor_id', new.follower_id,
      'actor_username', v_actor.username,
      'actor_display_name', v_actor.display_name
    ),
    'follow:' || new.follower_id::text
  )
  on conflict on constraint notifications_user_kind_dedupe_key do nothing;

  return new;
end;
$$;

revoke all on function public.notify_on_follow() from public, anon, authenticated;

create trigger follows_notify_new_follower
  after insert on public.follows
  for each row
  execute function public.notify_on_follow();

-- 5b. Reaction notification (to review author, no self-reactions, aggregated per review+group)
create or replace function public.notify_on_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review record;
  v_actor record;
  v_group_name text;
  v_round_number int;
  v_other_actors_count int;
begin
  select r.id, r.user_id, r.album_id, a.title as album_title
    into v_review
  from public.reviews r
  join public.albums a
    on a.id = r.album_id
  where r.id = new.review_id;

  if not found or v_review.user_id = new.user_id then
    return new;
  end if;

  -- Group scoping: notify only if review author is currently a member of this group.
  if not exists (
    select 1
    from public.group_members gm
    where gm.group_id = new.group_id
      and gm.user_id = v_review.user_id
  ) then
    return new;
  end if;

  select p.username::text as username, p.display_name
    into v_actor
  from public.profiles p
  where p.id = new.user_id;

  select g.name
    into v_group_name
  from public.groups g
  where g.id = new.group_id;

  if v_actor.display_name is null or v_group_name is null then
    return new;
  end if;

  select rnd.number
    into v_round_number
  from public.rounds rnd
  where rnd.group_id = new.group_id
    and rnd.album_id = v_review.album_id
  order by rnd.number desc
  limit 1;

  select count(distinct rx.user_id)::int
    into v_other_actors_count
  from public.reactions rx
  where rx.review_id = new.review_id
    and rx.group_id = new.group_id
    and rx.user_id <> v_review.user_id
    and rx.user_id <> new.user_id;

  insert into public.notifications (user_id, kind, payload, dedupe_key)
  values (
    v_review.user_id,
    'reaction',
    pg_catalog.jsonb_build_object(
      'actor_id', new.user_id,
      'actor_username', v_actor.username,
      'actor_display_name', v_actor.display_name,
      'reaction_kind', new.kind,
      'other_actors_count', coalesce(v_other_actors_count, 0),
      'review_id', new.review_id,
      'album_id', v_review.album_id,
      'album_title', v_review.album_title,
      'group_id', new.group_id,
      'group_name', v_group_name,
      'round_number', v_round_number
    ),
    'review:' || new.review_id::text || ':group:' || new.group_id::text
  )
  on conflict on constraint notifications_user_kind_dedupe_key do update
  set
    payload = excluded.payload,
    created_at = pg_catalog.now(),
    read_at = null;

  return new;
end;
$$;

revoke all on function public.notify_on_reaction() from public, anon, authenticated;

create trigger reactions_notify_author
  after insert on public.reactions
  for each row
  execute function public.notify_on_reaction();

-- 5c. Comment notification (to review author + earlier commenters in the same group, never commenter)
create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review record;
  v_actor record;
  v_group_name text;
  v_round_number int;
  v_recipient_id uuid;
begin
  select
    r.id,
    r.user_id,
    r.album_id,
    a.title as album_title,
    author_p.display_name as author_display_name
    into v_review
  from public.reviews r
  join public.albums a
    on a.id = r.album_id
  join public.profiles author_p
    on author_p.id = r.user_id
  where r.id = new.review_id;

  if not found then
    return new;
  end if;

  select p.username::text as username, p.display_name
    into v_actor
  from public.profiles p
  where p.id = new.user_id;

  select g.name
    into v_group_name
  from public.groups g
  where g.id = new.group_id;

  if v_actor.display_name is null or v_group_name is null then
    return new;
  end if;

  select rnd.number
    into v_round_number
  from public.rounds rnd
  where rnd.group_id = new.group_id
    and rnd.album_id = v_review.album_id
  order by rnd.number desc
  limit 1;

  for v_recipient_id in
    select distinct candidates.recipient_id
    from (
      select v_review.user_id as recipient_id
      union
      select c.user_id as recipient_id
      from public.comments c
      where c.review_id = new.review_id
        and c.group_id = new.group_id
        and c.id <> new.id
    ) candidates
    join public.group_members gm
      on gm.group_id = new.group_id
      and gm.user_id = candidates.recipient_id
    where candidates.recipient_id <> new.user_id
      and public._is_review_visible_to_internal(
        v_review.user_id,
        v_review.album_id,
        candidates.recipient_id
      )
  loop
    insert into public.notifications (user_id, kind, payload, dedupe_key)
    values (
      v_recipient_id,
      'comment',
      pg_catalog.jsonb_build_object(
        'comment_id', new.id,
        'actor_id', new.user_id,
        'actor_username', v_actor.username,
        'actor_display_name', v_actor.display_name,
        'review_id', new.review_id,
        'review_author_id', v_review.user_id,
        'review_author_display_name', v_review.author_display_name,
        'is_review_author', (v_recipient_id = v_review.user_id),
        'album_id', v_review.album_id,
        'album_title', v_review.album_title,
        'group_id', new.group_id,
        'group_name', v_group_name,
        'round_number', v_round_number
      ),
      'comment:' || new.id::text
    )
    on conflict on constraint notifications_user_kind_dedupe_key do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function public.notify_on_comment() from public, anon, authenticated;

create trigger comments_notify_thread
  after insert on public.comments
  for each row
  execute function public.notify_on_comment();

-- 5d. Round transition trigger (your_turn_to_pick and round_opened)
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
      or new.picker_deadline is distinct from old.picker_deadline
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

create trigger rounds_notify_transitions
  after insert or update on public.rounds
  for each row
  execute function public.notify_on_round_change();

-- =============================================================================
-- 6. Round revealed helper, updated advancement hook, and scheduled reminders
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
  return v_inserted;
end;
$$;

revoke all on function public._notify_round_revealed(uuid) from public, anon, authenticated;

-- Redefine _advance_group_rounds_locked to emit round_revealed when the latest round closes.
-- All M5 round semantics remain intact.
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
    -- Emit round_revealed once per member (deduped) even if future rounds were disabled.
    perform public._notify_round_revealed(v_latest.id);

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

-- Scheduler-only reminder sweep:
--   1. pick_deadline_soon (~12h before picker_deadline, to current picker)
--   2. round_closing_soon (~24h before closes_at, to unrated members)
--   3. round_revealed (rounds that closed within the last 48h, including groups with rounds_enabled = false)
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

  -- 2. Open round closing within 24 hours -> notify members who haven't rated yet.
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
  'Scheduler-only function (revoked from clients). Emits deduped pick_deadline_soon (~12h), round_closing_soon (~24h), and round_revealed notifications.';

revoke all on function public.send_round_reminders() from public, anon, authenticated;

-- Extend existing 15-minute pg_cron job (advance_all_rounds) to also sweep round reminders.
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

  perform public.send_round_reminders();

  return v_processed;
end;
$$;

revoke all on function public.advance_all_rounds() from public, anon, authenticated;

-- =============================================================================
-- 7. Polêmica SQL functions (SECURITY INVOKER, members only, respects blind rule)
-- =============================================================================

create or replace function public.group_polemica(target_group_id uuid)
returns table (
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  rating_count int,
  stddev double precision,
  mean_score double precision,
  min_score numeric(3, 1),
  max_score numeric(3, 1),
  spread numeric(3, 1),
  min_user_id uuid,
  min_username text,
  min_display_name text,
  max_user_id uuid,
  max_username text,
  max_display_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with visible_members as (
    select gm.user_id
    from public.group_members gm
    where gm.group_id = target_group_id
  ),
  group_album_pool as (
    select ga.album_id
    from public.group_albums ga
    where ga.group_id = target_group_id
    union
    select rnd.album_id
    from public.rounds rnd
    where rnd.group_id = target_group_id
      and rnd.album_id is not null
  ),
  visible_ratings as (
    select
      r.album_id,
      r.user_id,
      r.score,
      r.created_at,
      p.username::text as username,
      p.display_name
    from group_album_pool gap
    join public.reviews r
      on r.album_id = gap.album_id
    join visible_members vm
      on vm.user_id = r.user_id
    join public.profiles p
      on p.id = r.user_id
    where p.username is not null
  ),
  album_stats as (
    select
      vr.album_id,
      count(*)::int as rating_count,
      stddev_pop(vr.score::double precision) as stddev,
      avg(vr.score::double precision) as mean_score,
      min(vr.score) as min_score,
      max(vr.score) as max_score,
      (max(vr.score) - min(vr.score))::numeric(3, 1) as spread
    from visible_ratings vr
    group by vr.album_id
    having count(*) >= 3
      and stddev_pop(vr.score::double precision) > 0
  ),
  ranked as (
    select
      st.*,
      a.title as album_title,
      a.artist as album_artist,
      a.year as album_year,
      a.cover_url as album_cover_url
    from album_stats st
    join public.albums a
      on a.id = st.album_id
    order by st.stddev desc, st.spread desc, st.rating_count desc, a.title asc
    limit 1
  )
  select
    rk.album_id,
    rk.album_title,
    rk.album_artist,
    rk.album_year,
    rk.album_cover_url,
    rk.rating_count,
    rk.stddev,
    rk.mean_score,
    rk.min_score,
    rk.max_score,
    rk.spread,
    low_rater.user_id as min_user_id,
    low_rater.username as min_username,
    low_rater.display_name as min_display_name,
    high_rater.user_id as max_user_id,
    high_rater.username as max_username,
    high_rater.display_name as max_display_name
  from ranked rk
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rk.album_id
      and vr.score = rk.min_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) low_rater on true
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rk.album_id
      and vr.score = rk.max_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) high_rater on true;
$$;

comment on function public.group_polemica(uuid) is
  'Members only (SECURITY INVOKER). Among the group albums with >= 3 visible member ratings and spread > 0, returns the one with highest population std dev and its min/max raters.';

revoke all on function public.group_polemica(uuid) from public, anon;
grant execute on function public.group_polemica(uuid) to authenticated;

create or replace function public.round_polemica(target_round_id uuid)
returns table (
  album_id uuid,
  album_title text,
  album_artist text,
  album_year smallint,
  album_cover_url text,
  rating_count int,
  stddev double precision,
  mean_score double precision,
  min_score numeric(3, 1),
  max_score numeric(3, 1),
  spread numeric(3, 1),
  min_user_id uuid,
  min_username text,
  min_display_name text,
  max_user_id uuid,
  max_username text,
  max_display_name text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with target_round as (
    select rnd.id, rnd.group_id, rnd.album_id
    from public.rounds rnd
    where rnd.id = target_round_id
      and rnd.album_id is not null
  ),
  visible_ratings as (
    select
      tr.album_id,
      r.user_id,
      r.score,
      r.created_at,
      p.username::text as username,
      p.display_name
    from target_round tr
    join public.group_members gm
      on gm.group_id = tr.group_id
    join public.reviews r
      on r.album_id = tr.album_id
      and r.user_id = gm.user_id
    join public.profiles p
      on p.id = r.user_id
    where p.username is not null
  ),
  round_stats as (
    select
      vr.album_id,
      count(*)::int as rating_count,
      stddev_pop(vr.score::double precision) as stddev,
      avg(vr.score::double precision) as mean_score,
      min(vr.score) as min_score,
      max(vr.score) as max_score,
      (max(vr.score) - min(vr.score))::numeric(3, 1) as spread
    from visible_ratings vr
    group by vr.album_id
    having count(*) >= 3
      and stddev_pop(vr.score::double precision) > 0
  )
  select
    rs.album_id,
    a.title as album_title,
    a.artist as album_artist,
    a.year as album_year,
    a.cover_url as album_cover_url,
    rs.rating_count,
    rs.stddev,
    rs.mean_score,
    rs.min_score,
    rs.max_score,
    rs.spread,
    low_rater.user_id as min_user_id,
    low_rater.username as min_username,
    low_rater.display_name as min_display_name,
    high_rater.user_id as max_user_id,
    high_rater.username as max_username,
    high_rater.display_name as max_display_name
  from round_stats rs
  join public.albums a
    on a.id = rs.album_id
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rs.album_id
      and vr.score = rs.min_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) low_rater on true
  join lateral (
    select vr.user_id, vr.username, vr.display_name
    from visible_ratings vr
    where vr.album_id = rs.album_id
      and vr.score = rs.max_score
    order by vr.created_at asc, vr.username asc
    limit 1
  ) high_rater on true;
$$;

comment on function public.round_polemica(uuid) is
  'Members only (SECURITY INVOKER). Returns population std dev, spread, and min/max raters for a round album when >= 3 visible member ratings exist and spread > 0.';

revoke all on function public.round_polemica(uuid) from public, anon;
grant execute on function public.round_polemica(uuid) to authenticated;

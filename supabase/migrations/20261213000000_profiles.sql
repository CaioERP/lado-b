-- M0: profiles table, auth.users sync trigger, and RLS policies.
-- See docs/ROADMAP.md section 6.

create extension if not exists citext with schema extensions;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username extensions.citext unique,
  display_name text not null default '',
  bio text,
  avatar_url text,
  avatar_color text not null default '#B9A6FF',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format_check
    check (username is null or username::text ~ '^[a-z0-9_.]{3,20}$'),
  constraint profiles_bio_length_check
    check (bio is null or char_length(bio) <= 160),
  constraint profiles_avatar_color_check
    check (
      avatar_color in (
        '#B9A6FF',
        '#7FB8FF',
        '#F4A6C6',
        '#FFB86B',
        '#FFE07A',
        '#7EE0B8',
        '#9AD1D4',
        '#D7F75B'
      )
    )
);

comment on table public.profiles is 'User profiles visible to authenticated users.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  palette constant text[] := array[
    '#B9A6FF',
    '#7FB8FF',
    '#F4A6C6',
    '#FFB86B',
    '#FFE07A',
    '#7EE0B8',
    '#9AD1D4',
    '#D7F75B'
  ];
  meta_color text;
  picked_color text;
  resolved_name text;
  resolved_avatar text;
begin
  meta_color := nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'avatar_color', '')), '');
  if meta_color = any(palette) then
    picked_color := meta_color;
  else
    picked_color := palette[(pg_catalog.get_byte(pg_catalog.uuid_send(new.id), 0) % 8) + 1];
  end if;

  resolved_name := coalesce(
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'name', '')), ''),
    nullif(pg_catalog.split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuário'
  );

  resolved_avatar := coalesce(
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'avatar_url', '')), ''),
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'picture', '')), '')
  );

  insert into public.profiles (id, display_name, avatar_url, avatar_color)
  values (new.id, resolved_name, resolved_avatar, picked_color)
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon;
revoke insert, delete on table public.profiles from authenticated;
grant select, update on table public.profiles to authenticated;

create policy "Profiles are viewable by authenticated users"
  on public.profiles
  for select
  to authenticated
  using (true);

create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

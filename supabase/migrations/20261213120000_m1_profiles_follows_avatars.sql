-- M1: profiles constraints, follows table, follow counts view, profile search function,
-- and avatars Storage bucket + RLS policies.

create extension if not exists unaccent with schema extensions;

-- 1. Tighten profiles constraints: display_name length and reserved usernames.

alter table public.profiles
  add constraint profiles_display_name_length_check
    check (
      char_length(pg_catalog.btrim(display_name)) >= 1
      and char_length(display_name) <= 50
    );

alter table public.profiles
  add constraint profiles_username_not_reserved_check
    check (
      username is null
      or lower(username::text) <> all (
        array[
          'admin',
          'api',
          'app',
          'auth',
          'dev',
          'login',
          'logout',
          'sair',
          'perfil',
          'u',
          'configuracoes',
          'privacidade',
          'termos',
          'buscar',
          'grupos',
          'grupo',
          'rodada',
          'rodadas',
          'ladob',
          'lado_b',
          'lado.b',
          'suporte',
          'null',
          'undefined',
          'bem_vindo',
          'notificacoes',
          'fila',
          'album',
          'albuns',
          'match',
          'retrospectiva'
        ]
      )
    );

-- Ensure handle_new_user always produces a display_name within 1..50 chars.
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
  raw_name text;
  resolved_name text;
  resolved_avatar text;
begin
  meta_color := nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'avatar_color', '')), '');
  if meta_color = any(palette) then
    picked_color := meta_color;
  else
    picked_color := palette[(pg_catalog.get_byte(pg_catalog.uuid_send(new.id), 0) % 8) + 1];
  end if;

  raw_name := coalesce(
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'full_name', '')), ''),
    nullif(pg_catalog.btrim(coalesce(new.raw_user_meta_data->>'name', '')), ''),
    nullif(pg_catalog.split_part(coalesce(new.email, ''), '@', 1), ''),
    'Usuário'
  );
  resolved_name := coalesce(
    nullif(pg_catalog.btrim(pg_catalog.left(raw_name, 50)), ''),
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

-- 2. Follows table (one-way, no approval) + RLS.

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  constraint follows_no_self_follow_check check (follower_id <> followee_id)
);

comment on table public.follows is 'One-way follow relationships between users.';

create index follows_followee_id_idx on public.follows (followee_id);

alter table public.follows enable row level security;

revoke all on table public.follows from anon;
revoke update on table public.follows from authenticated;
grant select, insert, delete on table public.follows to authenticated;

create policy "Follows are viewable by authenticated users"
  on public.follows
  for select
  to authenticated
  using (true);

create policy "Users can follow others as themselves"
  on public.follows
  for insert
  to authenticated
  with check ((select auth.uid()) = follower_id);

create policy "Users can unfollow their own follows"
  on public.follows
  for delete
  to authenticated
  using ((select auth.uid()) = follower_id);

-- 3. Live profile follower/following counts view (no denormalized counters).

create or replace view public.profile_follow_counts
with (security_invoker = true) as
select
  p.id as profile_id,
  (select count(*)::int from public.follows f where f.followee_id = p.id) as followers_count,
  (select count(*)::int from public.follows f where f.follower_id = p.id) as following_count
from public.profiles p;

revoke all on table public.profile_follow_counts from anon;
grant select on table public.profile_follow_counts to authenticated;

-- 4. Accent- and case-insensitive people search (excludes caller, escapes LIKE wildcards).

create or replace function public.search_profiles(
  search_query text,
  max_results int default 20
)
returns table (
  id uuid,
  username text,
  display_name text,
  bio text,
  avatar_url text,
  avatar_color text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with normalized as (
    select
      extensions.unaccent(
        'extensions.unaccent'::regdictionary,
        lower(pg_catalog.ltrim(pg_catalog.btrim(coalesce(search_query, '')), '@'))
      ) as q,
      least(greatest(coalesce(max_results, 20), 1), 20) as lim
  ),
  escaped as (
    select
      q,
      lim,
      replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') as pattern
    from normalized
  )
  select
    p.id,
    p.username::text as username,
    p.display_name,
    p.bio,
    p.avatar_url,
    p.avatar_color
  from public.profiles p
  cross join escaped e
  where e.q <> ''
    and p.username is not null
    and p.id <> (select auth.uid())
    and (
      extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.username::text)) like '%' || e.pattern || '%' escape '\'
      or extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.display_name)) like '%' || e.pattern || '%' escape '\'
    )
  order by
    case
      when extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.username::text)) = e.q then 0
      when extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.username::text)) like e.pattern || '%' escape '\' then 1
      when extensions.unaccent('extensions.unaccent'::regdictionary, lower(p.display_name)) like e.pattern || '%' escape '\' then 2
      else 3
    end,
    lower(p.username::text) asc
  limit (select lim from escaped);
$$;

revoke all on function public.search_profiles(text, int) from public, anon;
grant execute on function public.search_profiles(text, int) to authenticated;

-- 5. Avatars bucket in Supabase Storage + RLS on storage.objects.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  307200,
  array['image/webp', 'image/jpeg', 'image/png']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Avatars are publicly readable"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

create policy "Users can upload own avatars"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can update own avatars"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete own avatars"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

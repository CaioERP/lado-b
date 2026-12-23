-- Rework do Artista: cache por artista do catálogo MusicBrainz (ano original e tipo de cada disco).
-- Spec: docs/superpowers/specs/2026-12-22-artista-rework-design.md

create table if not exists public.artist_catalogs (
  deezer_artist_id bigint primary key check (deezer_artist_id > 0),
  musicbrainz_artist_id uuid null,
  releases jsonb not null default '[]'::jsonb check (jsonb_typeof(releases) = 'array'),
  status text not null check (status in ('pending', 'ready', 'not_found')),
  attempted_at timestamptz not null default now(),
  fetched_at timestamptz null
);

alter table public.artist_catalogs enable row level security;

revoke all on table public.artist_catalogs from public, anon, authenticated;
grant select on table public.artist_catalogs to authenticated;
grant select, insert, update, delete on table public.artist_catalogs to service_role;

drop policy if exists artist_catalogs_select_authenticated on public.artist_catalogs;
create policy artist_catalogs_select_authenticated
  on public.artist_catalogs
  for select
  to authenticated
  using (true);

comment on table public.artist_catalogs is
  'Cache público de release-groups do MusicBrainz por deezer_artist_id; leitura autenticada, escrita exclusiva via service_role.';

-- Reserva atômica da tentativa de busca em background (`after()`), impedindo duas buscas simultâneas
-- e preservando os dados existentes quando uma linha `ready` é revalidada após 30 dias.
create or replace function public.reserve_artist_catalog_fetch(p_deezer_artist_id bigint)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with attempt as (
    insert into public.artist_catalogs (deezer_artist_id, status, attempted_at)
    select p_deezer_artist_id, 'pending', now()
    where p_deezer_artist_id is not null and p_deezer_artist_id > 0
    on conflict (deezer_artist_id) do update
      set attempted_at = now()
      where (
        public.artist_catalogs.status = 'pending'
        and public.artist_catalogs.attempted_at < now() - interval '10 minutes'
      )
      or (
        public.artist_catalogs.status = 'ready'
        and (
          public.artist_catalogs.fetched_at is null
          or public.artist_catalogs.fetched_at < now() - interval '30 days'
        )
        and public.artist_catalogs.attempted_at < now() - interval '10 minutes'
      )
      or (
        public.artist_catalogs.status = 'not_found'
        and (
          public.artist_catalogs.fetched_at is null
          or public.artist_catalogs.fetched_at < now() - interval '7 days'
        )
        and public.artist_catalogs.attempted_at < now() - interval '10 minutes'
      )
    returning 1
  )
  select exists (select 1 from attempt);
$$;

revoke all on function public.reserve_artist_catalog_fetch(bigint) from public, anon, authenticated;
grant execute on function public.reserve_artist_catalog_fetch(bigint) to service_role;

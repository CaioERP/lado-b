-- M8a: Top 4 display mode on profiles ('auto' = highest-rated visible reviews at read time,
-- 'manual' = user-curated picks in profile_top_albums).
-- Default is 'auto'; existing profiles that already have rows in profile_top_albums are
-- backfilled to 'manual' so curated Top 4s remain unchanged.
-- Table-level SELECT grants on public.profiles (authenticated + anon) and UPDATE grant
-- (authenticated own row) automatically cover the new column.

alter table public.profiles
  add column if not exists top_albums_mode text not null default 'auto';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_top_albums_mode_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_top_albums_mode_check
        check (top_albums_mode in ('auto', 'manual'));
  end if;
end
$$;

comment on column public.profiles.top_albums_mode is
  'Controls what the profile Top 4 slot displays: ''auto'' (4 highest-rated visible reviews at read time) or ''manual'' (profile_top_albums).';

-- Preserve existing curated Top 4s by switching any profile with rows in profile_top_albums to 'manual'.
update public.profiles p
set top_albums_mode = 'manual'
where p.top_albums_mode = 'auto'
  and exists (
    select 1
    from public.profile_top_albums t
    where t.user_id = p.id
  );

-- M8f: User interface locale preference on profiles ('pt-BR' or 'en'; null falls back to cookie / Accept-Language / pt-BR).
-- Table-level SELECT grants on public.profiles (authenticated + anon) and UPDATE grant
-- (authenticated own row via "Users can update own profile" RLS policy) automatically cover
-- the new column; no column-level grants exist on public.profiles.

alter table public.profiles
  add column if not exists locale text null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_locale_check'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_locale_check
        check (locale in ('pt-BR', 'en'));
  end if;
end
$$;

comment on column public.profiles.locale is
  'Preferred UI and Web Push notification locale for this user (''pt-BR'' or ''en''). Null means no saved preference (defaults to ''pt-BR'' for background notifications).';

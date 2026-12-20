-- Perfil rework: banner, review fixada, "Ouvindo agora" e ordem/visibilidade das seções.
-- Spec: docs/superpowers/specs/2026-12-20-perfil-rework-design.md
--
-- Exposição pública (anon): public.profiles já tem GRANT SELECT em nível de tabela para anon e
-- authenticated (m8a_public_profiles / profiles), mais a policy "Public profiles are viewable by
-- anon". Não existem grants por coluna, então as colunas novas ficam expostas do mesmo jeito que
-- as outras (perfil público, com username). A review fixada continua protegida pela RLS de
-- public.reviews (review_visible_to), que é aplicada a quem lê, nunca ao dono do perfil.
-- UPDATE: o GRANT de tabela + a policy "Users can update own profile" já cobrem as colunas novas.

-- 1. Colunas novas ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists banner_mode text not null default 'cor',
  add column if not exists banner_color text null,
  add column if not exists banner_pattern text not null default 'sulcos',
  add column if not exists banner_album_id uuid null references public.albums (id) on delete set null,
  add column if not exists banner_photo_path text null,
  add column if not exists pinned_review_id uuid null references public.reviews (id) on delete set null,
  add column if not exists now_playing_album_id uuid null references public.albums (id) on delete set null,
  add column if not exists now_playing_set_at timestamptz null,
  add column if not exists section_order text[] not null default '{}',
  add column if not exists hidden_sections text[] not null default '{}';

-- 2. Checks ----------------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_mode_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_mode_check
        check (banner_mode in ('capa', 'cor', 'foto'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_color_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_color_check
        check (
          banner_color is null
          or banner_color in (
            '#B9A6FF',
            '#7FB8FF',
            '#F4A6C6',
            '#FFB86B',
            '#FFE07A',
            '#7EE0B8',
            '#9AD1D4',
            '#D7F75B'
          )
        );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_pattern_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_pattern_check
        check (banner_pattern in ('liso', 'sulcos'));
  end if;

  -- O arquivo precisa estar na pasta do próprio usuário (bucket avatars), direto na pasta.
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_banner_photo_path_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_banner_photo_path_check
        check (
          banner_photo_path is null
          or (
            starts_with(banner_photo_path, id::text || '/')
            and char_length(banner_photo_path) <= 120
            and position('/' in substr(banner_photo_path, char_length(id::text) + 2)) = 0
            and position('..' in banner_photo_path) = 0
          )
        );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_section_order_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_section_order_check
        check (
          section_order <@ array['review', 'top_discos', 'musicas', 'notas', 'numeros', 'generos']::text[]
          and cardinality(section_order) <= 6
        );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_hidden_sections_check' and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_hidden_sections_check
        check (
          hidden_sections <@ array['review', 'top_discos', 'musicas', 'notas', 'numeros', 'generos']::text[]
          and cardinality(hidden_sections) <= 6
        );
  end if;
end
$$;

comment on column public.profiles.banner_mode is
  'Banner do perfil: ''cor'' (padrão), ''capa'' (capa de um disco avaliado) ou ''foto'' (imagem enviada).';
comment on column public.profiles.banner_color is
  'Cor do banner (paleta do avatar). Null = usar a cor do avatar.';
comment on column public.profiles.banner_pattern is
  'Padrão do banner no modo cor: ''liso'' ou ''sulcos'' (anéis de vinil).';
comment on column public.profiles.banner_album_id is
  'Disco cuja capa vira banner no modo ''capa''. Precisa existir review do próprio perfil (trigger).';
comment on column public.profiles.banner_photo_path is
  'Caminho da foto do banner no bucket avatars, na pasta do próprio usuário ({uid}/banner-{timestamp}.ext).';
comment on column public.profiles.pinned_review_id is
  'Review fixada no perfil. Precisa ser do próprio perfil (trigger); só aparece para quem a RLS deixa ler.';
comment on column public.profiles.now_playing_album_id is
  'Disco de "Ouvindo agora". Só é exibido por 7 dias depois de now_playing_set_at (checado na leitura).';
comment on column public.profiles.section_order is
  'Ordem escolhida das seções do perfil; chaves que faltam entram no fim, na ordem padrão.';
comment on column public.profiles.hidden_sections is
  'Seções do perfil que a pessoa escondeu.';

-- 3. Trigger de validação ---------------------------------------------------------------------
-- Impede fixar a review de outra pessoa e usar como banner um disco que o perfil nunca avaliou.
-- SECURITY DEFINER para não depender da RLS de public.reviews; só o trigger usa a função.

create or replace function public.profiles_validate_customization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.pinned_review_id is not null
     and (tg_op = 'INSERT' or new.pinned_review_id is distinct from old.pinned_review_id)
     and not exists (
       select 1
       from public.reviews r
       where r.id = new.pinned_review_id
         and r.user_id = new.id
     )
  then
    raise exception 'pinned_review_id must reference a review owned by the profile'
      using errcode = '23514',
            constraint = 'profiles_pinned_review_owner_check';
  end if;

  if new.banner_mode = 'capa'
     and new.banner_album_id is not null
     and (
       tg_op = 'INSERT'
       or new.banner_album_id is distinct from old.banner_album_id
       or new.banner_mode is distinct from old.banner_mode
     )
     and not exists (
       select 1
       from public.reviews r
       where r.album_id = new.banner_album_id
         and r.user_id = new.id
     )
  then
    raise exception 'banner_album_id must be an album reviewed by the profile'
      using errcode = '23514',
            constraint = 'profiles_banner_album_reviewed_check';
  end if;

  return new;
end;
$$;

revoke all on function public.profiles_validate_customization() from public, anon, authenticated;

drop trigger if exists profiles_validate_customization on public.profiles;

create trigger profiles_validate_customization
  before insert or update on public.profiles
  for each row
  execute function public.profiles_validate_customization();

-- 4. Bucket avatars: a foto do banner pode ter até 2 MB ---------------------------------------
-- As policies de storage.objects (pasta do próprio usuário) já cobrem o upload. O limite antigo
-- (300 KB) era para o avatar já comprimido no navegador, que continua comprimindo; os tipos
-- permitidos (webp, jpeg, png) já são os do banner.

update storage.buckets
set file_size_limit = 2097152
where id = 'avatars';

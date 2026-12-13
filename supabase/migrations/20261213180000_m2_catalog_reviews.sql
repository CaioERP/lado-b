-- M2: catalog tables (albums, tracks, genres, album_genres), reviews, review_tags,
-- profile_top_albums, listen_queue, review_visible_to hook, RLS policies, and
-- security_invoker stats views.
-- See docs/ROADMAP.md section 6.

-- 1. Catalog tables (read-only for authenticated, written only via server admin client).

create table public.albums (
  id uuid primary key default gen_random_uuid(),
  deezer_id bigint not null unique,
  title text not null,
  artist text not null,
  year smallint,
  cover_url text,
  track_count int not null default 0,
  deezer_url text,
  created_at timestamptz not null default now(),
  constraint albums_deezer_id_positive_check check (deezer_id > 0),
  constraint albums_title_not_empty_check check (char_length(pg_catalog.btrim(title)) >= 1),
  constraint albums_artist_not_empty_check check (char_length(pg_catalog.btrim(artist)) >= 1),
  constraint albums_year_range_check check (year is null or (year >= 1900 and year <= 2100)),
  constraint albums_track_count_nonnegative_check check (track_count >= 0)
);

comment on table public.albums is 'Albums imported on demand from Deezer. Readable by authenticated users; written only on the server.';

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  album_id uuid not null references public.albums (id) on delete cascade,
  disc_number smallint not null default 1,
  position smallint not null,
  title text not null,
  duration_s int,
  constraint tracks_disc_number_positive_check check (disc_number >= 1),
  constraint tracks_position_positive_check check (position >= 1),
  constraint tracks_title_not_empty_check check (char_length(pg_catalog.btrim(title)) >= 1),
  constraint tracks_duration_nonnegative_check check (duration_s is null or duration_s >= 0),
  constraint tracks_album_disc_position_key unique (album_id, disc_number, position),
  constraint tracks_id_album_id_key unique (id, album_id)
);

comment on table public.tracks is 'Album tracks imported from Deezer. Includes unique (id, album_id) for composite FK enforcement.';

create index tracks_album_id_idx on public.tracks (album_id, disc_number, position);

create table public.genres (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  parent_id uuid references public.genres (id) on delete set null,
  source text not null,
  constraint genres_slug_format_check check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  constraint genres_name_not_empty_check check (char_length(pg_catalog.btrim(name)) >= 1),
  constraint genres_source_check check (source in ('deezer', 'curated'))
);

comment on table public.genres is 'Broad genres from Deezer and curated fine genres (optional Last.fm allowlist).';

create table public.album_genres (
  album_id uuid not null references public.albums (id) on delete cascade,
  genre_id uuid not null references public.genres (id) on delete cascade,
  weight numeric(3, 2) not null default 1.00,
  primary key (album_id, genre_id),
  constraint album_genres_weight_range_check check (weight > 0 and weight <= 1)
);

comment on table public.album_genres is 'Many-to-many link between albums and genres with relevance weight.';

create index album_genres_genre_id_idx on public.album_genres (genre_id);

-- 2. Blind-round visibility hook (M5 replaces the body with the active blind-round rule).

create or replace function public.review_visible_to(
  author_id uuid,
  album_id uuid,
  reader_id uuid
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select true;
$$;

comment on function public.review_visible_to(uuid, uuid, uuid) is
  'Single source of truth for review visibility. Always true in M2; M5 enforces blind rounds here.';

revoke all on function public.review_visible_to(uuid, uuid, uuid) from public, anon;
grant execute on function public.review_visible_to(uuid, uuid, uuid) to authenticated;

-- 3. Reviews, quick tags, Top 4, and personal listen queue.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  album_id uuid not null references public.albums (id) on delete cascade,
  score numeric(3, 1) not null,
  body text,
  favorite_track_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reviews_user_album_key unique (user_id, album_id),
  constraint reviews_score_step_check check (
    score >= 0
    and score <= 10
    and (score * 2) = trunc(score * 2)
  ),
  constraint reviews_body_length_check check (body is null or char_length(body) <= 5000),
  constraint reviews_favorite_track_same_album_fkey
    foreign key (favorite_track_id, album_id)
    references public.tracks (id, album_id)
    on delete set null (favorite_track_id)
);

comment on table public.reviews is 'Global album reviews (one per user per album). Read visibility is gated by review_visible_to().';

create index reviews_album_id_idx on public.reviews (album_id);
create index reviews_user_id_created_at_idx on public.reviews (user_id, created_at desc);

create trigger reviews_set_updated_at
  before update on public.reviews
  for each row
  execute function public.set_updated_at();

create table public.review_tags (
  review_id uuid not null references public.reviews (id) on delete cascade,
  tag text not null,
  primary key (review_id, tag),
  constraint review_tags_allowed_check check (
    tag in (
      'Viciante',
      'Produção impecável',
      'Letra forte',
      'Cresceu em mim',
      'Melhor da carreira',
      'Superestimado',
      'Pra ouvir de fone',
      'Clássico'
    )
  )
);

comment on table public.review_tags is 'Fixed pt-BR quick tags attached to a review. Mirrors REVIEW_QUICK_TAGS in TypeScript.';

create table public.profile_top_albums (
  user_id uuid not null references public.profiles (id) on delete cascade,
  position smallint not null,
  album_id uuid not null references public.albums (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, position),
  constraint profile_top_albums_position_check check (position between 1 and 4),
  constraint profile_top_albums_user_album_key unique (user_id, album_id)
);

comment on table public.profile_top_albums is 'Up to 4 pinned favorite albums displayed on a user profile.';

create table public.listen_queue (
  user_id uuid not null references public.profiles (id) on delete cascade,
  album_id uuid not null references public.albums (id) on delete cascade,
  recommended_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (user_id, album_id)
);

comment on table public.listen_queue is 'Private per-user "quero ouvir" album queue.';

create index listen_queue_user_id_added_at_idx on public.listen_queue (user_id, added_at desc);

-- 4. Row Level Security and explicit table grants (nothing for anon).

-- Catalog tables: read-only for authenticated, no writes.
alter table public.albums enable row level security;
revoke all on table public.albums from anon, authenticated;
grant select on table public.albums to authenticated;

create policy "Albums are viewable by authenticated users"
  on public.albums
  for select
  to authenticated
  using (true);

alter table public.tracks enable row level security;
revoke all on table public.tracks from anon, authenticated;
grant select on table public.tracks to authenticated;

create policy "Tracks are viewable by authenticated users"
  on public.tracks
  for select
  to authenticated
  using (true);

alter table public.genres enable row level security;
revoke all on table public.genres from anon, authenticated;
grant select on table public.genres to authenticated;

create policy "Genres are viewable by authenticated users"
  on public.genres
  for select
  to authenticated
  using (true);

alter table public.album_genres enable row level security;
revoke all on table public.album_genres from anon, authenticated;
grant select on table public.album_genres to authenticated;

create policy "Album genres are viewable by authenticated users"
  on public.album_genres
  for select
  to authenticated
  using (true);

-- Reviews: visible via review_visible_to(); writable only by owner.
alter table public.reviews enable row level security;
revoke all on table public.reviews from anon;
grant select, insert, update, delete on table public.reviews to authenticated;

create policy "Reviews are viewable when visible to reader"
  on public.reviews
  for select
  to authenticated
  using (public.review_visible_to(user_id, album_id, (select auth.uid())));

create policy "Users can create own reviews"
  on public.reviews
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own reviews"
  on public.reviews
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own reviews"
  on public.reviews
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Review tags: follow parent review visibility; writable only by parent review owner.
alter table public.review_tags enable row level security;
revoke all on table public.review_tags from anon;
revoke update on table public.review_tags from authenticated;
grant select, insert, delete on table public.review_tags to authenticated;

create policy "Review tags are viewable when parent review is visible"
  on public.review_tags
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_tags.review_id
        and public.review_visible_to(r.user_id, r.album_id, (select auth.uid()))
    )
  );

create policy "Users can add tags to own reviews"
  on public.review_tags
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.reviews r
      where r.id = review_tags.review_id
        and r.user_id = (select auth.uid())
    )
  );

create policy "Users can remove tags from own reviews"
  on public.review_tags
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.reviews r
      where r.id = review_tags.review_id
        and r.user_id = (select auth.uid())
    )
  );

-- Profile Top 4: readable by authenticated, writable only by owner.
alter table public.profile_top_albums enable row level security;
revoke all on table public.profile_top_albums from anon;
grant select, insert, update, delete on table public.profile_top_albums to authenticated;

create policy "Top albums are viewable by authenticated users"
  on public.profile_top_albums
  for select
  to authenticated
  using (true);

create policy "Users can insert own top albums"
  on public.profile_top_albums
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own top albums"
  on public.profile_top_albums
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own top albums"
  on public.profile_top_albums
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Listen queue: strictly private to owner.
alter table public.listen_queue enable row level security;
revoke all on table public.listen_queue from anon;
revoke update on table public.listen_queue from authenticated;
grant select, insert, delete on table public.listen_queue to authenticated;

create policy "Users can view own listen queue"
  on public.listen_queue
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add to own listen queue"
  on public.listen_queue
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can remove from own listen queue"
  on public.listen_queue
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. On-demand stats views (security_invoker = true so review RLS applies).

create or replace view public.profile_review_stats
with (security_invoker = true) as
select
  p.id as user_id,
  count(r.id)::int as review_count,
  round(avg(r.score)::numeric, 2)::numeric(4, 2) as average_score
from public.profiles p
left join public.reviews r on r.user_id = p.id
group by p.id;

comment on view public.profile_review_stats is 'On-demand review count and average score per profile (respects review RLS).';

revoke all on table public.profile_review_stats from anon;
grant select on table public.profile_review_stats to authenticated;

create or replace view public.profile_score_distribution
with (security_invoker = true) as
select
  r.user_id,
  r.score,
  count(*)::int as review_count
from public.reviews r
group by r.user_id, r.score;

comment on view public.profile_score_distribution is 'On-demand 0.5-step score distribution per profile (respects review RLS).';

revoke all on table public.profile_score_distribution from anon;
grant select on table public.profile_score_distribution to authenticated;

create or replace view public.album_review_stats
with (security_invoker = true) as
select
  a.id as album_id,
  count(r.id)::int as review_count,
  round(avg(r.score)::numeric, 2)::numeric(4, 2) as average_score
from public.albums a
left join public.reviews r on r.album_id = a.id
group by a.id;

comment on view public.album_review_stats is 'On-demand review count and average score per album (respects review RLS).';

revoke all on table public.album_review_stats from anon;
grant select on table public.album_review_stats to authenticated;

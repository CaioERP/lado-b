-- M8a: Optional per-track ratings (0–10 in 0.5 steps), completely independent from
-- album reviews, protected by the same blind-round visibility rule (review_visible_to).
--
-- Blind-round interaction:
-- - A user may rate tracks even without having written an album review.
-- - Blind rounds continue to key on having reviewed the album (`public.reviews`), so
--   rating tracks alone does NOT unlock hidden scores of an open blind round.
-- - Reading `public.track_ratings` uses `public.review_visible_to(user_id, album_id, auth.uid())`,
--   so another member's track ratings are hidden while a shared round is open and unreviewed
--   by the reader, and become visible as soon as the reader publishes an album review or
--   the round closes.

create table public.track_ratings (
  user_id uuid not null references public.profiles (id) on delete cascade,
  track_id uuid not null,
  album_id uuid not null references public.albums (id) on delete cascade,
  score numeric(3, 1) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, track_id),
  constraint track_ratings_track_same_album_fkey
    foreign key (track_id, album_id)
    references public.tracks (id, album_id)
    on delete cascade,
  constraint track_ratings_score_step_check check (
    score >= 0
    and score <= 10
    and (score * 2) = trunc(score * 2)
  )
);

comment on table public.track_ratings is
  'Optional per-track ratings (0–10 in 0.5 steps), independent from album reviews. Read visibility is gated by review_visible_to() (blind rounds key on album reviews).';

create index track_ratings_album_id_idx on public.track_ratings (album_id);
create index track_ratings_user_id_idx on public.track_ratings (user_id);

create trigger track_ratings_set_updated_at
  before update on public.track_ratings
  for each row
  execute function public.set_updated_at();

alter table public.track_ratings enable row level security;
revoke all on table public.track_ratings from anon;
grant select, insert, update, delete on table public.track_ratings to authenticated;

create policy "Track ratings are viewable when visible to reader"
  on public.track_ratings
  for select
  to authenticated
  using (public.review_visible_to(user_id, album_id, (select auth.uid())));

create policy "Users can create own track ratings"
  on public.track_ratings
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update own track ratings"
  on public.track_ratings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete own track ratings"
  on public.track_ratings
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

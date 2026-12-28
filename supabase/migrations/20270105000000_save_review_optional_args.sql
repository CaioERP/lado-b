-- Allows omitting optional parameters (p_body, p_favorite_track_id, p_tags) when calling save_review.
-- Deploy note: apply this migration before shipping application code that omits null fields.

create or replace function public.save_review(
  p_album_id uuid,
  p_score numeric,
  p_body text default null,
  p_favorite_track_id uuid default null,
  p_tags text[] default '{}'::text[]
)
returns table (
  review_id uuid,
  is_first boolean
)
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_id uuid;
  v_review_id uuid;
begin
  if v_user_id is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select r.id
    into v_existing_id
  from public.reviews r
  where r.user_id = v_user_id
    and r.album_id = p_album_id;

  insert into public.reviews (
    user_id,
    album_id,
    score,
    body,
    favorite_track_id
  ) values (
    v_user_id,
    p_album_id,
    p_score,
    p_body,
    p_favorite_track_id
  )
  on conflict (user_id, album_id) do update
    set
      score = excluded.score,
      body = excluded.body,
      favorite_track_id = excluded.favorite_track_id
  returning id into v_review_id;

  delete from public.review_tags rt
  where rt.review_id = v_review_id;

  if p_tags is not null and pg_catalog.cardinality(p_tags) > 0 then
    insert into public.review_tags (review_id, tag)
    select v_review_id, t.tag
    from pg_catalog.unnest(p_tags) as t(tag);
  end if;

  review_id := v_review_id;
  is_first := v_existing_id is null;
  return next;
end;
$$;

comment on function public.save_review(uuid, numeric, text, uuid, text[]) is
  'Saves or updates the caller''s review and replaces its quick tags atomically under RLS (security invoker).';

revoke all on function public.save_review(uuid, numeric, text, uuid, text[]) from public, anon;
grant execute on function public.save_review(uuid, numeric, text, uuid, text[]) to authenticated;

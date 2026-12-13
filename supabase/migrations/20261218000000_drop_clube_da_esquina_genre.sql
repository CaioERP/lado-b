-- "Clube da Esquina" was in the curated genre allowlist as a movement, but it is also the
-- album's title (Last.fm tags the album with its own name), so it showed up as a category in
-- the genre profile ("gosto por gênero"). It was removed from the allowlist and the seed;
-- this drops the genre row already in the catalog. album_genres links cascade, and the album
-- keeps its MPB tag.
delete from public.genres where slug = 'clube-da-esquina';

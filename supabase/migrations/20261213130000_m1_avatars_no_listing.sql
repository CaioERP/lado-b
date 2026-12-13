-- M1 review: stop anyone from listing the avatars bucket.
--
-- The bucket is public, so avatar images are served by their public URL without
-- going through RLS. A SELECT policy open to `public` only added the ability to
-- list every object through the Storage API, which exposes every user's id.
-- Owners still need SELECT on their own objects for `remove()` and upserts.

drop policy if exists "Avatars are publicly readable" on storage.objects;

create policy "Users can read own avatar objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

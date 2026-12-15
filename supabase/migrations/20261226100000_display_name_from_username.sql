-- Accounts created with e-mail + password got the e-mail's local part as their display name
-- (handle_new_user falls back to split_part(email, '@', 1)), so the app showed something that
-- looks like the person's e-mail. From now on the onboarding action swaps that default for the
-- chosen @username; this backfills the accounts that already exist.
--
-- Only rows whose display name is still exactly that e-mail-derived default are touched, so
-- names people typed themselves (and Google names) stay as they are.

update public.profiles as p
set display_name = p.username
from auth.users as u
where u.id = p.id
  and p.username is not null
  and u.email is not null
  and p.display_name = pg_catalog.left(pg_catalog.btrim(pg_catalog.split_part(u.email, '@', 1)), 50);

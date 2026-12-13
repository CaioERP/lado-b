-- M0 local dev seed: 6 users with shared dev password "ladob-dev-123".
-- Used with the dev-only quick login to test multi-user flows without six Google accounts.

do $$
declare
  seed_users constant jsonb := '[
    {"id": "11111111-1111-4111-8111-111111111101", "email": "voce@ladob.dev", "display_name": "Você", "username": "voce", "avatar_color": "#D7F75B"},
    {"id": "11111111-1111-4111-8111-111111111102", "email": "nina@ladob.dev", "display_name": "Nina", "username": "nina", "avatar_color": "#B9A6FF"},
    {"id": "11111111-1111-4111-8111-111111111103", "email": "rafa@ladob.dev", "display_name": "Rafa", "username": "rafa", "avatar_color": "#7FB8FF"},
    {"id": "11111111-1111-4111-8111-111111111104", "email": "bia@ladob.dev",  "display_name": "Bia",  "username": "bia",  "avatar_color": "#F4A6C6"},
    {"id": "11111111-1111-4111-8111-111111111105", "email": "leo@ladob.dev",  "display_name": "Léo",  "username": "leo",  "avatar_color": "#FFB86B"},
    {"id": "11111111-1111-4111-8111-111111111106", "email": "theo@ladob.dev", "display_name": "Theo", "username": "theo", "avatar_color": "#7EE0B8"}
  ]'::jsonb;
  u jsonb;
  uid uuid;
  uemail text;
  udisplay text;
  uusername text;
  ucolor text;
  hashed_pw text;
begin
  hashed_pw := extensions.crypt('ladob-dev-123', extensions.gen_salt('bf'));

  for u in select * from jsonb_array_elements(seed_users) loop
    uid := (u->>'id')::uuid;
    uemail := u->>'email';
    udisplay := u->>'display_name';
    uusername := u->>'username';
    ucolor := u->>'avatar_color';

    insert into auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at,
      confirmation_token,
      email_change,
      email_change_token_new,
      email_change_token_current,
      email_change_confirm_status,
      recovery_token,
      phone_change,
      phone_change_token,
      reauthentication_token
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      uid,
      'authenticated',
      'authenticated',
      uemail,
      hashed_pw,
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'full_name', udisplay,
        'avatar_color', ucolor
      ),
      now(),
      now(),
      '',
      '',
      '',
      '',
      0,
      '',
      '',
      '',
      ''
    )
    on conflict (id) do nothing;

    insert into auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    values (
      uid,
      uid,
      uid::text,
      jsonb_build_object(
        'sub', uid::text,
        'email', uemail,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    )
    on conflict do nothing;

    update public.profiles
    set
      username = uusername,
      display_name = udisplay,
      avatar_color = ucolor
    where id = uid;
  end loop;
end;
$$;

import process from 'node:process';
import { createClient } from '@supabase/supabase-js';
import { getDevSeedPassword } from '../../src/lib/auth/dev-seed-password.mjs';
import { DEV_SEED_USERS } from '../../src/lib/auth/dev-seed-users.mjs';
import { loadLocalEnv, requireEnv } from './env.mjs';

loadLocalEnv();

const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
const password = getDevSeedPassword();

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function listAllUsers() {
  const usersByEmail = new Map();
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list users: ${error.message}`);
    }

    for (const user of data.users) {
      if (user.email) {
        usersByEmail.set(user.email.toLowerCase(), user);
      }
    }

    if (data.users.length < perPage) {
      break;
    }
    page += 1;
  }

  return usersByEmail;
}

const existingByEmail = await listAllUsers();

let createdCount = 0;
let skippedCount = 0;

for (const seedUser of DEV_SEED_USERS) {
  const email = seedUser.email.toLowerCase();
  const existing = existingByEmail.get(email);
  let userId;

  if (existing) {
    userId = existing.id;
    skippedCount += 1;
    console.log(`Skipped existing user ${email} (@${seedUser.username})`);
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: seedUser.displayName,
        avatar_color: seedUser.avatarColor,
      },
    });

    if (error || !data.user) {
      console.error(`Failed to create user ${email}: ${error?.message ?? 'unknown error'}`);
      process.exit(1);
    }

    userId = data.user.id;
    createdCount += 1;
    console.log(`Created user ${email} (@${seedUser.username})`);
  }

  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      username: seedUser.username,
      display_name: seedUser.displayName,
      avatar_color: seedUser.avatarColor,
    })
    .eq('id', userId);

  if (profileError) {
    console.error(`Failed to update profile for ${email}: ${profileError.message}`);
    process.exit(1);
  }
}

console.log(
  `Seed complete: ${createdCount} created, ${skippedCount} skipped, ${DEV_SEED_USERS.length} profiles synced.`,
);

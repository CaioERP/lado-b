import process from 'node:process';
import { createClient } from '@supabase/supabase-js';
import { loadLocalEnv, requireEnv } from './env.mjs';

const DEV_EMAIL_DOMAIN = '@ladob.dev';

loadLocalEnv();

const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

async function listDevUsers() {
  const devUsers = [];
  let page = 1;
  const perPage = 200;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      throw new Error(`Failed to list users: ${error.message}`);
    }

    for (const user of data.users) {
      if (user.email && user.email.toLowerCase().endsWith(DEV_EMAIL_DOMAIN)) {
        devUsers.push(user);
      }
    }

    if (data.users.length < perPage) {
      break;
    }
    page += 1;
  }

  return devUsers;
}

const devUsers = await listDevUsers();

if (devUsers.length === 0) {
  console.log(`No ${DEV_EMAIL_DOMAIN} users found.`);
  process.exit(0);
}

for (const user of devUsers) {
  const { error } = await supabase.auth.admin.deleteUser(user.id);
  if (error) {
    console.error(`Failed to delete ${user.email}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Deleted ${user.email}`);
}

console.log(`Unseed complete: removed ${devUsers.length} ${DEV_EMAIL_DOMAIN} user(s).`);

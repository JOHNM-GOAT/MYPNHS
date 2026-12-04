// Usage (from web/): node --env-file=.env.local scripts/bootstrap-head.mts <employee-id> "<Full Name>" [real-email]
// Creates the very first School Head. Refuses if one already exists.
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const [employeeId, fullName, realEmail] = process.argv.slice(2);
if (!employeeId || !fullName) {
  console.error('Usage: node --env-file=.env.local scripts/bootstrap-head.mts <employee-id> "<Full Name>" [real-email]');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const domain = process.env.AUTH_EMAIL_DOMAIN;
if (!url || !secret || !domain) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY / AUTH_EMAIL_DOMAIN');
  process.exit(1);
}

const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const username = employeeId.trim().toLowerCase();
const email = (realEmail ?? `${username}@${domain}`).trim().toLowerCase();
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const password = Array.from({ length: 11 }, () => alphabet[randomInt(alphabet.length)]).join('') + String(randomInt(10));

const { data, error } = await admin.auth.admin.createUser({
  email, password, email_confirm: true,
  app_metadata: { roles: ['school_head'], must_change_password: true },
});
if (error || !data.user) {
  console.error(`createUser failed: ${error?.message}`);
  process.exit(1);
}
const { data: rpc, error: rpcError } = await admin.rpc('bootstrap_school_head', {
  p_user_id: data.user.id, p_username: username, p_full_name: fullName.trim(),
});
const result = (rpc as { result?: string } | null)?.result;
if (rpcError || result !== 'OK') {
  await admin.auth.admin.deleteUser(data.user.id);
  console.error(`bootstrap failed: ${rpcError?.message ?? result}`);
  process.exit(1);
}
console.log(`School Head created.\n  Login ID: ${employeeId}\n  Temporary password: ${password}\n  (must be changed at first sign-in)`);

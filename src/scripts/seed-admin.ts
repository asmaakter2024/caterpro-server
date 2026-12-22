/**
 * One-time admin seed (§5.3) — creates the first ADMIN account.
 *
 * Reads ADMIN_NAME / ADMIN_EMAIL / ADMIN_PASSWORD from api/.env, creates the
 * user through Better Auth's server API (same schema/validation as sign-up),
 * then assigns the backend-only `role` field with the native driver.
 * If the email already exists the script stops without touching that account.
 *
 * Run: npm run seed:admin
 */
import 'dotenv/config';
import { getAuth } from '../lib/auth.js';
import { getMongoClient } from '../config/db.js';

async function main(): Promise<void> {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in api/.env');
  }

  const users = getMongoClient().db().collection('users');

  // Case-insensitive exact match — never modify an existing account.
  const safe = email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const existing = await users.findOne({ email: new RegExp(`^${safe}$`, 'i') });
  if (existing) {
    console.log(`[seed-admin] ${email} already exists — nothing changed.`);
    return;
  }

  // Supported server API — creates the user (role/isActive come from their
  // schema defaults: CUSTOMER / true because both are input: false).
  const { user } = await getAuth().api.signUpEmail({ body: { name, email, password } });

  // Admin-only field: set server-side with the native driver, never from input.
  const update = await users.updateOne({ email }, { $set: { role: 'ADMIN' } });
  if (update.matchedCount === 0) {
    throw new Error(`Created ${email} but could not assign the ADMIN role — set it manually.`);
  }

  console.log(`[seed-admin] ADMIN account ready: ${email} (${name})`);
}

main()
  .then(() => process.exit(0))
  .catch((error: unknown) => {
    console.error('[seed-admin] failed:', error instanceof Error ? error.message : error);
    process.exit(1);
  });

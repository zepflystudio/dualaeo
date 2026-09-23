// Prints a fresh sign-in link for the super admin, for local development.
// Usage: node scripts/admin-link.mjs [email] [callbackURL]
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';

const email = (process.argv[2] ?? process.env.SEED_ADMIN_EMAIL ?? '').toLowerCase().trim();
const callbackURL = process.argv[3] ?? '/admin';
const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
if (!email) throw new Error('Pass an email or set SEED_ADMIN_EMAIL.');

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const user = await db.query('select role from "User" where email = $1', [email]);
if (user.rowCount === 0) throw new Error(`No user with email ${email}.`);

const token = randomBytes(24).toString('base64url');
await db.query(
  `insert into "Verification" (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
   values ($1, $2, $3, now() + interval '15 minutes', now(), now())`,
  [randomBytes(12).toString('hex'), token, JSON.stringify({ email })],
);
await db.end();

console.log(`\n${email} (${user.rows[0].role}) — valid for 15 minutes, single use:\n`);
console.log(`${appUrl}/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(callbackURL)}\n`);

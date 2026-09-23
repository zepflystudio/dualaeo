// Creates or resets a super admin: `pnpm admin:create -- <email> <password>`
import 'dotenv/config';
import { randomBytes, scryptSync } from 'node:crypto';
import { Client } from 'pg';

// pnpm forwards the `--` separator too, so drop it.
const [email, password] = process.argv.slice(2).filter((arg) => arg !== '--');
if (!email || !password) {
  console.error('Usage: pnpm admin:create -- <email> <password>');
  process.exit(1);
}
if (password.length < 8) {
  console.error('Use a password of at least 8 characters.');
  process.exit(1);
}

/** Better Auth's default hash: scrypt, stored as "<salt>:<hex>". */
function hash(plain) {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(plain.normalize('NFKC'), salt, 64, { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 });
  return `${salt}:${key.toString('hex')}`;
}

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

const address = email.toLowerCase().trim();
const existing = await db.query('select id from "User" where email = $1', [address]);

let userId = existing.rows[0]?.id;
if (userId) {
  await db.query('update "User" set role = $2, "emailVerified" = true, "updatedAt" = now() where id = $1', [userId, 'SUPER_ADMIN']);
} else {
  userId = `usr_${randomBytes(12).toString('hex')}`;
  await db.query(
    `insert into "User" (id, email, name, role, "emailVerified", "createdAt", "updatedAt")
     values ($1, $2, $3, 'SUPER_ADMIN', true, now(), now())`,
    [userId, address, address.split('@')[0]],
  );
}

// Better Auth keeps the password on a credential Account row.
const account = await db.query(`select id from "Account" where "userId" = $1 and "providerId" = 'credential'`, [userId]);
if (account.rowCount > 0) {
  await db.query('update "Account" set password = $2, "updatedAt" = now() where id = $1', [account.rows[0].id, hash(password)]);
} else {
  await db.query(
    `insert into "Account" (id, "userId", "accountId", "providerId", password, "createdAt", "updatedAt")
     values ($1, $2, $3, 'credential', $4, now(), now())`,
    [`acc_${randomBytes(12).toString('hex')}`, userId, address, hash(password)],
  );
}

await db.end();
console.log(`\nSuper admin ready: ${address}`);
console.log(`Sign in at ${process.env.APP_URL ?? 'http://localhost:3000'}/login with that email and the password you passed.\n`);

// Creates or resets a super admin: `pnpm admin:create -- <email> <password>`
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { getAuth } from '../src/lib/auth';
import { prisma } from '../src/lib/db';

// pnpm forwards the `--` separator too, so drop it.
const [email, password] = process.argv.slice(2).filter((arg) => arg !== '--');

async function main(): Promise<void> {
  if (!email || !password) {
    throw new Error('Usage: pnpm admin:create -- <email> <password>');
  }
  if (password.length < 8) {
    throw new Error('Use a password of at least 8 characters.');
  }

  const address = email.toLowerCase().trim();

  // Better Auth owns the hash format, so let it do the hashing.
  const auth = await getAuth();
  const context = await auth.$context;
  const hashed = await context.password.hash(password);

  const user = await prisma.user.upsert({
    where: { email: address },
    create: {
      id: `usr_${randomBytes(12).toString('hex')}`,
      email: address,
      name: address.split('@')[0],
      role: 'SUPER_ADMIN',
      emailVerified: true,
    },
    update: { role: 'SUPER_ADMIN', emailVerified: true },
  });

  const existing = await prisma.account.findFirst({
    where: { userId: user.id, providerId: 'credential' },
    select: { id: true },
  });

  if (existing) {
    await prisma.account.update({ where: { id: existing.id }, data: { password: hashed } });
  } else {
    await prisma.account.create({
      data: {
        id: `acc_${randomBytes(12).toString('hex')}`,
        userId: user.id,
        // Better Auth keys a credential account by the user id.
        accountId: user.id,
        providerId: 'credential',
        password: hashed,
      },
    });
  }

  console.log(`\nSuper admin ready: ${address}`);
  console.log(`Sign in at ${process.env.APP_URL ?? 'http://localhost:3000'}/login, then open /admin.\n`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

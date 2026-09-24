import 'dotenv/config';
import { prisma } from './lib/db';

/**
 * Makes sure the owner can sign in, on every boot. The catalogue seed also
 * does this, but the seed lives in the pre-deploy command and a deploy without
 * one would leave production with no way in. Idempotent and cheap: it only
 * touches two rows, and does nothing at all unless both variables are set.
 */
async function main(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase().trim();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email || !password) {
    console.log('[bootstrap-admin] SEED_ADMIN_EMAIL or SEED_ADMIN_PASSWORD not set — skipping.');
    return;
  }
  if (password.length < 8) {
    console.error('[bootstrap-admin] SEED_ADMIN_PASSWORD is shorter than 8 characters — skipping.');
    return;
  }

  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name: email.split('@')[0], role: 'SUPER_ADMIN', emailVerified: true },
    update: { role: 'SUPER_ADMIN', emailVerified: true },
  });

  const { getAuth } = await import('./lib/auth');
  const context = await (await getAuth()).$context;
  const hashed = await context.password.hash(password);

  const existing = await prisma.account.findFirst({
    where: { userId: user.id, providerId: 'credential' },
    select: { id: true },
  });

  if (existing) {
    await prisma.account.update({ where: { id: existing.id }, data: { password: hashed } });
  } else {
    await prisma.account.create({
      data: { userId: user.id, accountId: user.id, providerId: 'credential', password: hashed },
    });
  }

  console.log(`[bootstrap-admin] ${email} can sign in with a password.`);
}

main()
  .catch((error: unknown) => {
    // Never stop a deploy because of this: the site should still come up.
    console.error('[bootstrap-admin] failed', error);
  })
  .finally(() => prisma.$disconnect());

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { requireEnv, isProduction } from './env';

const globalForPrisma = globalThis as unknown as { __aeoPrisma?: PrismaClient };

function createClient(): PrismaClient {
  const adapter = new PrismaPg({ connectionString: requireEnv('DATABASE_URL') });
  return new PrismaClient({
    adapter,
    log: isProduction() ? ['error'] : ['error', 'warn'],
  });
}

function client(): PrismaClient {
  if (!globalForPrisma.__aeoPrisma) {
    globalForPrisma.__aeoPrisma = createClient();
  }
  return globalForPrisma.__aeoPrisma;
}

/**
 * Lazy Prisma singleton: the connection is only opened on first real use, so
 * importing this module during `next build` never needs a database.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const instance = client();
    const value = Reflect.get(instance, prop, receiver) as unknown;
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

export async function disconnectPrisma(): Promise<void> {
  if (globalForPrisma.__aeoPrisma) {
    await globalForPrisma.__aeoPrisma.$disconnect();
    globalForPrisma.__aeoPrisma = undefined;
  }
}

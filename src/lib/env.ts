import { z } from 'zod';

/**
 * The only variables that live in the environment. Every other credential is
 * stored encrypted in the database and managed from /admin/integrations.
 */
const envSchema = z.object({
  DATABASE_URL: z.string().default(''),
  APP_URL: z.string().default('http://localhost:3000'),
  AUTH_SECRET: z.string().default(''),
  ENCRYPTION_KEY: z.string().default(''),
  // Mocked by default while developing and in tests; a production deploy has
  // to ask for fixtures out loud, or it would quietly sell made-up answers.
  AI_MOCK: z.string().optional(),
  SEED_ADMIN_EMAIL: z.string().default(''),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | undefined;

export function env(): ServerEnv {
  if (!cached) {
    cached = envSchema.parse({
      DATABASE_URL: process.env.DATABASE_URL,
      APP_URL: process.env.APP_URL,
      AUTH_SECRET: process.env.AUTH_SECRET,
      ENCRYPTION_KEY: process.env.ENCRYPTION_KEY,
      AI_MOCK: process.env.AI_MOCK ?? (process.env.NODE_ENV === 'production' ? '0' : '1'),
      SEED_ADMIN_EMAIL: process.env.SEED_ADMIN_EMAIL,
      NODE_ENV: process.env.NODE_ENV,
    });
  }
  return cached;
}

/** Reads a required env var, failing loudly at the point of use (not at import). */
export function requireEnv(key: 'DATABASE_URL' | 'AUTH_SECRET' | 'ENCRYPTION_KEY'): string {
  const value = env()[key];
  if (!value) {
    throw new Error(`Missing required environment variable ${key}. See .env.example.`);
  }
  return value;
}

export function appUrl(): string {
  return env().APP_URL.replace(/\/$/, '');
}

/** AI_MOCK=1 means: never call a real provider, use deterministic fixtures. */
export function isAiMock(): boolean {
  return env().AI_MOCK === '1';
}

export function isProduction(): boolean {
  return env().NODE_ENV === 'production';
}

/** Test hook — forces the next env() call to re-read process.env. */
export function resetEnvCache(): void {
  cached = undefined;
}

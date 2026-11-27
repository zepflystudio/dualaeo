import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { magicLink } from 'better-auth/plugins';
import { prisma } from './db';
import { appUrl, env, requireEnv } from './env';
import { getProviderConfig } from './settings';
import { sendMagicLinkEmail } from './email';

type AuthInstance = Awaited<ReturnType<typeof build>>;

let instance: AuthInstance | undefined;
let builtAt = 0;

/** Google credentials live in the database, so the instance is rebuilt periodically. */
const REBUILD_AFTER_MS = 60_000;

export function invalidateAuth(): void {
  instance = undefined;
}

/** Built as one literal so the plugin endpoints stay in the inferred type. */
async function build() {
  const google = await getProviderConfig('google_oauth').catch(() => ({}) as Record<string, string>);

  const socialProviders =
    google.clientId && google.clientSecret
      ? {
          google: {
            clientId: google.clientId,
            clientSecret: google.clientSecret,
            redirectURI: `${appUrl()}/api/auth/callback/google`,
          },
        }
      : undefined;

  return betterAuth({
    appName: 'BrandStudio360',
    baseURL: appUrl(),
    secret: requireEnv('AUTH_SECRET'),
    database: prismaAdapter(prisma, { provider: 'postgresql' }),
    // Buyers can set a password during onboarding so they never have to wait for
    // an email link. Magic links stay the default way in.
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    user: {
      additionalFields: {
        role: { type: 'string', required: false, defaultValue: 'CLIENT', input: false },
        lastLoginAt: { type: 'date', required: false, input: false },
      },
    },
    account: {
      accountLinking: { enabled: true, trustedProviders: ['google'] },
    },
    advanced: {
      database: { generateId: false },
      cookiePrefix: 'aeo',
    },
    trustedOrigins: [appUrl()],
    databaseHooks: {
      session: {
        create: {
          after: async (session) => {
            // Sign-in history for the Security tab (spec 14.10).
            try {
              const user = await prisma.user.findUnique({ where: { id: session.userId }, select: { email: true } });
              await prisma.loginEvent.create({
                data: {
                  userId: session.userId,
                  email: user?.email ?? '',
                  ip: session.ipAddress ?? '',
                  userAgent: (session.userAgent ?? '').slice(0, 300),
                  method: 'session',
                },
              });
              await prisma.user.update({ where: { id: session.userId }, data: { lastLoginAt: new Date() } });
            } catch {
              // Never block a sign-in because history could not be written.
            }
          },
        },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 60 * 15,
        disableSignUp: false,
        sendMagicLink: async ({ email, url }) => {
          await sendMagicLinkEmail({ to: email, url });
        },
      }),
    ],
    ...(socialProviders ? { socialProviders } : {}),
  });
}

/** Better Auth instance, cached per process and refreshed when DB config changes. */
export async function getAuth(): Promise<AuthInstance> {
  if (!instance || Date.now() - builtAt > REBUILD_AFTER_MS) {
    instance = await build();
    builtAt = Date.now();
  }
  return instance;
}

export function isSeedAdminEmail(email: string): boolean {
  const seed = env().SEED_ADMIN_EMAIL.trim().toLowerCase();
  return seed.length > 0 && seed === email.trim().toLowerCase();
}

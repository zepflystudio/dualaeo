import { randomBytes } from 'node:crypto';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendMagicLinkEmail } from '@/lib/email';
import { ensureAccount } from './provision';

/**
 * Signing the buyer in straight after a verified payment (spec 13.3).
 *
 * The signature check only proves the payment happened, so this creates the
 * user and the workspace on the FREE plan. Entitlements still come from the
 * verified webhook alone: `provisionPurchase` moves the workspace onto the paid
 * plan when `subscription.activated` / `payment.captured` arrives.
 */

/** Minutes the auto sign-in link in the redirect stays usable. */
const ENTRY_TTL_MINUTES = 5;
/** The backup link in the email is for a person reading their inbox later. */
const BACKUP_TTL_MINUTES = 60;

type SessionDetails = {
  businessName?: string | null;
  domain?: string | null;
  industrySlug?: string | null;
  country?: string | null;
  city?: string | null;
  leadId?: string | null;
  workspaceId?: string | null;
};

/**
 * A single-use sign-in token. Better Auth owns the Verification row, deletes it
 * on use and rejects it after `expiresAt`, so the link in the redirect works
 * exactly once and only for a few minutes.
 */
async function issueSignInUrl(email: string, callbackURL: string, minutes: number): Promise<string> {
  const token = randomBytes(24).toString('base64url');
  await prisma.verification.create({
    data: {
      identifier: token,
      value: JSON.stringify({ email: email.toLowerCase().trim() }),
      expiresAt: new Date(Date.now() + minutes * 60_000),
    },
  });
  return `/api/auth/magic-link/verify?token=${encodeURIComponent(token)}&callbackURL=${encodeURIComponent(callbackURL)}`;
}

export type CheckoutEntry = { url: string; workspaceId: string };

/**
 * Called once the gateway signature has been verified. Returns the URL that
 * signs the buyer in and drops them on onboarding — they must never meet the
 * sign-in page straight after paying.
 */
export async function prepareCheckoutEntry(sessionId: string): Promise<CheckoutEntry | null> {
  const session = await prisma.checkoutSession.findUnique({ where: { id: sessionId } });
  if (!session) return null;

  // The buyer gets an account, not entitlements: the webhook grants those.
  const freePlan = await prisma.plan.findFirst({ where: { kind: 'FREE' }, orderBy: { sortOrder: 'asc' } });
  if (!freePlan) return null;

  const details = (session.details ?? {}) as SessionDetails;
  const { user, workspace } = await ensureAccount(
    {
      planKey: 'free',
      email: session.email,
      businessName: details.businessName ?? undefined,
      domain: details.domain ?? undefined,
      industrySlug: details.industrySlug ?? undefined,
      country: details.country ?? undefined,
      city: details.city ?? undefined,
      leadId: details.leadId ?? null,
      workspaceId: session.workspaceId ?? details.workspaceId ?? null,
      currency: session.currency,
    },
    freePlan.id,
  );

  // The webhook finds the same workspace by id and upgrades it in place.
  await prisma.checkoutSession.update({
    where: { id: session.id },
    data: { workspaceId: workspace.id, details: { ...details, workspaceId: workspace.id } },
  });

  const url = await issueSignInUrl(user.email, '/app/onboarding', ENTRY_TTL_MINUTES);
  return { url, workspaceId: workspace.id };
}

/**
 * The backup link, sent alongside the receipt: the auto sign-in link is burned
 * by the redirect, so a buyer who closes the tab needs a fresh one.
 */
export async function sendBackupSignInEmail(email: string): Promise<void> {
  try {
    const path = await issueSignInUrl(email, '/app/onboarding', BACKUP_TTL_MINUTES);
    await sendMagicLinkEmail({ to: email, url: `${appUrl()}${path}` });
  } catch {
    // A missing backup link must never fail a paid checkout.
  }
}

import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { prisma } from '@/lib/db';
import { provisionPurchase, type PurchaseDetails } from './provision';
import type { PaymentProvider, SubscriptionStatus } from '@/generated/prisma/enums';

export type WebhookOutcome = { handled: boolean; note: string };

/** Prefix on `WebhookEvent.error` for processing that threw (and may be retried). */
export const FAILED_PREFIX = 'failed: ';

/**
 * Records the provider's event id before doing any work. A duplicate delivery
 * hits the unique index and is skipped, which is what makes every handler
 * below safe to replay.
 */
export async function claimWebhookEvent(input: {
  provider: string;
  eventId: string;
  type: string;
  payload: unknown;
}): Promise<{ fresh: boolean; id: string }> {
  const existing = await prisma.webhookEvent.findUnique({
    where: { provider_eventId: { provider: input.provider, eventId: input.eventId } },
  });
  // A delivery whose processing threw is retried; one that was handled or ignored is not.
  if (existing) {
    const failed = existing.error?.startsWith(FAILED_PREFIX) ?? false;
    return { fresh: existing.processedAt === null || failed, id: existing.id };
  }

  const created = await prisma.webhookEvent.create({
    data: {
      provider: input.provider,
      eventId: input.eventId,
      type: input.type,
      payload: (input.payload ?? {}) as object,
    },
  });
  return { fresh: true, id: created.id };
}

export async function markWebhookProcessed(id: string, error?: string): Promise<void> {
  await prisma.webhookEvent.update({
    where: { id },
    data: { processedAt: new Date(), error: error ?? null },
  });
}

export function detailsFromMetadata(metadata: Record<string, string | undefined>): PurchaseDetails {
  return {
    planKey: metadata.planKey ?? '',
    email: metadata.email ?? '',
    businessName: metadata.businessName || undefined,
    domain: metadata.domain || undefined,
    industrySlug: metadata.industrySlug || undefined,
    country: metadata.country || undefined,
    city: metadata.city || undefined,
    interval: metadata.interval === 'YEAR' ? 'YEAR' : metadata.interval === 'MONTH' ? 'MONTH' : undefined,
    leadId: metadata.leadId || null,
    workspaceId: metadata.workspaceId || null,
  };
}

export async function handleSuccessfulPayment(input: {
  provider: PaymentProvider;
  providerPaymentId: string;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  amount: number;
  currency: string;
  details: PurchaseDetails;
}): Promise<WebhookOutcome> {
  if (!input.details.planKey || !input.details.email) {
    return { handled: false, note: 'Missing planKey or email in gateway metadata.' };
  }

  const result = await provisionPurchase({
    ...input.details,
    provider: input.provider,
    providerPaymentId: input.providerPaymentId,
    providerCustomerId: input.providerCustomerId ?? null,
    providerSubscriptionId: input.providerSubscriptionId ?? null,
    amount: input.amount,
    currency: input.currency,
  });

  return {
    handled: true,
    note: result.alreadyProcessed
      ? `Already provisioned workspace ${result.workspaceId}.`
      : `Provisioned workspace ${result.workspaceId}.`,
  };
}

export async function updateSubscriptionStatus(input: {
  provider: PaymentProvider;
  providerSubId: string;
  status: SubscriptionStatus;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  cancelAt?: Date | null;
}): Promise<WebhookOutcome> {
  const subscription = await prisma.subscription.findUnique({
    where: {
      provider_providerSubId: { provider: input.provider, providerSubId: input.providerSubId },
    },
  });
  if (!subscription) return { handled: false, note: 'Unknown subscription.' };

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: {
      status: input.status,
      periodStart: input.periodStart ?? subscription.periodStart,
      periodEnd: input.periodEnd ?? subscription.periodEnd,
      cancelAt: input.cancelAt ?? subscription.cancelAt,
      graceUntil: input.status === 'ACTIVE' ? null : subscription.graceUntil,
    },
  });

  if (input.status === 'CANCELLED') {
    await prisma.workspace.update({
      where: { id: subscription.workspaceId },
      data: { status: 'CANCELLED' },
    });
  } else if (input.status === 'ACTIVE') {
    await prisma.workspace.update({
      where: { id: subscription.workspaceId },
      data: { status: 'ACTIVE' },
    });
  }

  return { handled: true, note: `Subscription ${subscription.id} → ${input.status}.` };
}

const GRACE_DAYS = 7;

/**
 * A failed payment starts the dunning ladder: emails on day 0, 3 and 7, and a
 * 7-day grace period before the workspace is paused.
 */
export async function handleFailedPayment(input: {
  provider: PaymentProvider;
  providerSubId: string | null;
  providerPaymentId: string;
  amount: number;
  currency: string;
}): Promise<WebhookOutcome> {
  if (!input.providerSubId) return { handled: false, note: 'No subscription on the failed payment.' };

  const subscription = await prisma.subscription.findUnique({
    where: {
      provider_providerSubId: { provider: input.provider, providerSubId: input.providerSubId },
    },
  });
  if (!subscription) return { handled: false, note: 'Unknown subscription.' };

  const graceUntil = new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000);

  await prisma.subscription.update({
    where: { id: subscription.id },
    data: { status: 'PAST_DUE', graceUntil },
  });
  await prisma.workspace.update({
    where: { id: subscription.workspaceId },
    data: { status: 'PAST_DUE' },
  });

  await prisma.payment.upsert({
    where: {
      provider_providerId: { provider: input.provider, providerId: input.providerPaymentId },
    },
    create: {
      workspaceId: subscription.workspaceId,
      subscriptionId: subscription.id,
      provider: input.provider,
      providerId: input.providerPaymentId,
      kind: 'subscription',
      amount: input.amount,
      currency: input.currency,
      status: 'FAILED',
    },
    update: { status: 'FAILED' },
  });

  const day = 24 * 60 * 60;
  for (const step of [0, 3, 7] as const) {
    await enqueue(
      QUEUES.dunning,
      { subscriptionId: subscription.id, step },
      {
        singletonKey: `dunning:${subscription.id}:${step}:${graceUntil.toISOString().slice(0, 10)}`,
        startAfter: step * day,
      },
    );
  }

  return { handled: true, note: `Dunning started for subscription ${subscription.id}.` };
}

export async function handleRefund(input: {
  provider: PaymentProvider;
  providerPaymentId: string;
}): Promise<WebhookOutcome> {
  const payment = await prisma.payment.findUnique({
    where: {
      provider_providerId: { provider: input.provider, providerId: input.providerPaymentId },
    },
  });
  if (!payment) return { handled: false, note: 'Unknown payment.' };

  await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } });
  return { handled: true, note: `Payment ${payment.id} marked refunded.` };
}

export async function recordInvoice(input: {
  provider: PaymentProvider;
  providerId: string;
  providerSubId: string | null;
  number: string | null;
  amount: number;
  currency: string;
  status: 'PAID' | 'OPEN' | 'VOID' | 'UNCOLLECTIBLE';
  hostedUrl?: string | null;
  pdfUrl?: string | null;
  periodStart?: Date | null;
  periodEnd?: Date | null;
}): Promise<void> {
  const subscription = input.providerSubId
    ? await prisma.subscription.findUnique({
        where: {
          provider_providerSubId: {
            provider: input.provider,
            providerSubId: input.providerSubId,
          },
        },
      })
    : null;

  const data = {
    workspaceId: subscription?.workspaceId ?? null,
    subscriptionId: subscription?.id ?? null,
    number: input.number,
    amount: input.amount,
    currency: input.currency,
    status: input.status,
    hostedUrl: input.hostedUrl ?? null,
    pdfUrl: input.pdfUrl ?? null,
    periodStart: input.periodStart ?? null,
    periodEnd: input.periodEnd ?? null,
  };

  await prisma.invoice.upsert({
    where: { provider_providerId: { provider: input.provider, providerId: input.providerId } },
    create: { provider: input.provider, providerId: input.providerId, ...data },
    update: data,
  });
}

import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendTemplate } from '@/lib/email';
import { normalizeDomain } from '@/lib/free-check/limits';
import { planGrants, snapshotForPlan } from '@/lib/entitlements';
import { issueInvoice } from './invoices';
import type {
  BillingInterval,
  BillingMode,
  PaymentProvider,
  SubscriptionStatus,
} from '@/generated/prisma/enums';

export type PurchaseDetails = {
  planKey: string;
  email: string;
  /** MONTH or YEAR for subscriptions; ignored for one-time plans. */
  interval?: BillingInterval;
  businessName?: string;
  domain?: string;
  industrySlug?: string;
  country?: string;
  city?: string;
  leadId?: string | null;
  workspaceId?: string | null;
  /** Billing details collected at checkout, kept for the invoice. */
  fullName?: string;
  phone?: string;
  address?: string;
  utm?: Record<string, string>;
};

export type ProvisionInput = PurchaseDetails & {
  provider: PaymentProvider;
  /** Gateway's own id for the payment — the idempotency key. Null when a subscription activates before its first charge arrives. */
  providerPaymentId: string | null;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  providerPlanId?: string | null;
  planPriceId?: string | null;
  billingMode?: BillingMode;
  periodStart?: Date | null;
  periodEnd?: Date | null;
  checkoutSessionId?: string | null;
  amount: number;
  currency: string;
  simulated?: boolean;
};

export type ProvisionResult = {
  workspaceId: string;
  userId: string;
  paymentId: string | null;
  subscriptionId: string | null;
  alreadyProcessed: boolean;
};

export function addInterval(from: Date, interval: BillingInterval): Date {
  const next = new Date(from);
  if (interval === 'YEAR') next.setUTCFullYear(next.getUTCFullYear() + 1);
  else next.setUTCMonth(next.getUTCMonth() + 1);
  return next;
}

/**
 * Turns a successful checkout into a usable account. Idempotent on the
 * payment id and on the gateway subscription id — replayed webhooks return the
 * first result rather than creating a second workspace.
 */
export async function provisionPurchase(input: ProvisionInput): Promise<ProvisionResult> {
  if (input.providerPaymentId) {
    const existing = await prisma.payment.findUnique({
      where: { provider_providerId: { provider: input.provider, providerId: input.providerPaymentId } },
      include: { subscription: { select: { id: true } } },
    });
    if (existing?.workspaceId) return alreadyDone(existing.workspaceId, existing.id, existing.subscription?.id ?? null);
  }
  if (input.providerSubscriptionId) {
    const existing = await prisma.subscription.findUnique({
      where: { provider_providerSubId: { provider: input.provider, providerSubId: input.providerSubscriptionId } },
    });
    if (existing && existing.status === 'ACTIVE' && !input.providerPaymentId) {
      return alreadyDone(existing.workspaceId, null, existing.id);
    }
  }

  const plan = await prisma.plan.findUnique({ where: { key: input.planKey } });
  if (!plan) throw new Error(`Unknown plan "${input.planKey}".`);
  if (plan.kind === 'FREE') throw new Error('The free plan cannot be purchased.');

  const { user, workspace, lead, created } = await ensureAccount(input, plan.id);
  const isSubscription = plan.kind === 'RECURRING';
  const interval: BillingInterval = isSubscription ? (input.interval === 'YEAR' ? 'YEAR' : 'MONTH') : 'ONCE';

  let subscriptionId: string | null = null;
  if (isSubscription) {
    const periodStart = input.periodStart ?? new Date();
    const periodEnd = input.periodEnd ?? addInterval(periodStart, interval);
    const status: SubscriptionStatus = 'ACTIVE';
    // What they bought, frozen: plan edits reach them at renewal unless an admin applies them now.
    const entitlementSnapshot = await snapshotForPlan(plan.id);
    const providerSubId = input.providerSubscriptionId ?? input.providerPaymentId ?? `sub_${workspace.id}_${Date.now()}`;

    const subscription = await prisma.subscription.upsert({
      where: { provider_providerSubId: { provider: input.provider, providerSubId } },
      create: {
        workspaceId: workspace.id,
        planId: plan.id,
        provider: input.provider,
        providerCustomerId: input.providerCustomerId ?? null,
        providerSubId,
        providerPlanId: input.providerPlanId ?? null,
        planPriceId: input.planPriceId ?? null,
        billingMode: input.billingMode ?? 'SUBSCRIPTION',
        checkoutSessionId: input.checkoutSessionId ?? null,
        status,
        currency: input.currency.toUpperCase(),
        amount: input.amount,
        interval,
        periodStart,
        periodEnd,
        entitlementSnapshot,
        utm: (input.utm ?? {}) as object,
      },
      update: { status, periodStart, periodEnd, graceUntil: null, entitlementSnapshot, workspaceId: workspace.id },
    });
    subscriptionId = subscription.id;
  }

  const payment = input.providerPaymentId
    ? await recordPayment({
        workspaceId: workspace.id,
        subscriptionId,
        provider: input.provider,
        providerPaymentId: input.providerPaymentId,
        kind: isSubscription ? 'subscription' : 'one_time',
        amount: input.amount,
        currency: input.currency,
        email: user.email,
        meta: { planKey: plan.key, simulated: Boolean(input.simulated) },
        description: `${plan.name}${isSubscription ? ` (${interval === 'YEAR' ? 'yearly' : 'monthly'})` : ''}`,
      })
    : null;

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { planId: plan.id, status: 'ACTIVE' },
  });

  if (lead && !lead.convertedWorkspaceId) {
    await prisma.lead.update({ where: { id: lead.id }, data: { convertedWorkspaceId: workspace.id } });
  }

  await onboard({
    workspaceId: workspace.id,
    email: user.email,
    planId: plan.id,
    planName: plan.name,
    isSubscription,
    paymentId: payment?.id ?? null,
    firstTime: created || !input.workspaceId,
  });

  await writeAuditLog({
    actorId: null,
    action: 'payment.provisioned',
    entity: payment ? 'Payment' : 'Subscription',
    entityId: payment?.id ?? subscriptionId ?? workspace.id,
    diff: { planKey: plan.key, workspaceId: workspace.id, provider: input.provider, amount: input.amount },
  });

  return {
    workspaceId: workspace.id,
    userId: user.id,
    paymentId: payment?.id ?? null,
    subscriptionId,
    alreadyProcessed: false,
  };
}

async function alreadyDone(workspaceId: string, paymentId: string | null, subscriptionId: string | null): Promise<ProvisionResult> {
  const membership = await prisma.membership.findFirst({ where: { workspaceId }, select: { userId: true } });
  return { workspaceId, userId: membership?.userId ?? '', paymentId, subscriptionId, alreadyProcessed: true };
}

/** User + workspace + OWNER membership, filled from the checkout details or the free-check lead. */
export async function ensureAccount(details: PurchaseDetails & { currency: string }, planId: string) {
  const email = details.email.toLowerCase().trim();
  const lead = details.leadId
    ? await prisma.lead.findUnique({ where: { id: details.leadId }, include: { industry: true } })
    : await prisma.lead.findFirst({ where: { email }, orderBy: { createdAt: 'desc' }, include: { industry: true } });

  const businessName = details.businessName ?? lead?.businessName ?? email.split('@')[0];
  const domain = normalizeDomain(details.domain ?? lead?.domain ?? `${email.split('@')[1]}`);
  const industry = details.industrySlug
    ? await prisma.industry.findUnique({ where: { slug: details.industrySlug } })
    : (lead?.industry ?? null);
  const city = details.city ?? lead?.city ?? null;

  // First-touch attribution follows the buyer onto their user row (spec 11.8).
  const attribution = details.utm && Object.keys(details.utm).length ? (details.utm as object) : undefined;
  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name: businessName, role: 'CLIENT', ...(attribution ? { attribution } : {}) },
    update: {},
  });

  const candidates = [
    details.workspaceId ? await prisma.workspace.findUnique({ where: { id: details.workspaceId } }) : null,
    await prisma.workspace.findFirst({ where: { domain } }),
  ];
  const found = candidates.find((workspace) => workspace !== null) ?? null;
  if (found) {
    await ensureMembership(found.id, user.id);
    return { user, workspace: found, lead, created: false };
  }

  const workspace = await prisma.workspace.create({
    data: {
      name: businessName,
      domain,
      brandNames: [businessName],
      industryId: industry?.id ?? null,
      isLocalBusiness: Boolean(industry?.isLocal && city),
      country: (details.country ?? lead?.country ?? 'US').toUpperCase(),
      city: industry?.isLocal ? city : null,
      currency: details.currency.toUpperCase(),
      planId,
      status: 'ACTIVE',
      memberships: { create: { userId: user.id, role: 'OWNER' } },
    },
  });
  return { user, workspace, lead, created: true };
}

async function ensureMembership(workspaceId: string, userId: string): Promise<void> {
  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId, workspaceId } },
    create: { userId, workspaceId, role: 'OWNER' },
    update: {},
  });
}

/**
 * Records a successful charge once (idempotent on provider + id), issues our
 * own invoice for it and emails the receipt.
 */
export async function recordPayment(input: {
  workspaceId: string;
  subscriptionId: string | null;
  provider: PaymentProvider;
  providerPaymentId: string;
  kind: 'subscription' | 'one_time';
  amount: number;
  currency: string;
  email: string;
  description: string;
  meta?: Record<string, unknown>;
  periodStart?: Date | null;
  periodEnd?: Date | null;
}): Promise<{ id: string; fresh: boolean }> {
  const existing = await prisma.payment.findUnique({
    where: { provider_providerId: { provider: input.provider, providerId: input.providerPaymentId } },
  });
  if (existing?.status === 'SUCCEEDED' || existing?.status === 'REFUNDED') return { id: existing.id, fresh: false };

  const payment = await prisma.payment.upsert({
    where: { provider_providerId: { provider: input.provider, providerId: input.providerPaymentId } },
    create: {
      workspaceId: input.workspaceId,
      subscriptionId: input.subscriptionId,
      provider: input.provider,
      providerId: input.providerPaymentId,
      kind: input.kind,
      amount: input.amount,
      currency: input.currency.toUpperCase(),
      status: 'SUCCEEDED',
      email: input.email,
      meta: (input.meta ?? {}) as object,
    },
    update: { status: 'SUCCEEDED', amount: input.amount, subscriptionId: input.subscriptionId },
  });

  await issueInvoice({
    paymentId: payment.id,
    description: input.description,
    periodStart: input.periodStart ?? null,
    periodEnd: input.periodEnd ?? null,
  });

  await sendTemplate({
    to: input.email,
    template: 'payment-receipt',
    workspaceId: input.workspaceId,
    payload: {
      planName: input.description,
      amount: `${input.currency.toUpperCase()} ${input.amount.toFixed(2)}`,
      reference: input.providerPaymentId,
      billingUrl: `${appUrl()}/app/${input.workspaceId}/billing`,
    },
  });

  return { id: payment.id, fresh: true };
}

/** First scan + welcome email. One-time plans run the full audit instead. */
async function onboard(input: {
  workspaceId: string;
  email: string;
  planId: string;
  planName: string;
  isSubscription: boolean;
  paymentId: string | null;
  firstTime: boolean;
}): Promise<void> {
  if (!input.isSubscription) {
    await enqueue(
      QUEUES.fullAudit,
      { workspaceId: input.workspaceId, paymentId: input.paymentId ?? undefined },
      { singletonKey: `audit:${input.paymentId ?? input.workspaceId}` },
    );
    const grants = await planGrants({ id: input.planId });
    await sendTemplate({
      to: input.email,
      template: 'audit-ready',
      workspaceId: input.workspaceId,
      payload: {
        businessName: input.planName,
        score: 0,
        promptCount: grants?.grants.tracked_prompts?.limit ?? 0,
        dashboardUrl: `${appUrl()}/app/${input.workspaceId}`,
      },
    });
    return;
  }

  // The onboarding promise (spec 13.6): the first scan starts within minutes.
  await enqueue(
    QUEUES.weeklyScan,
    { workspaceId: input.workspaceId },
    { singletonKey: `weekly:${input.workspaceId}:onboarding` },
  );
  if (input.firstTime) {
    await sendTemplate({
      to: input.email,
      template: 'welcome',
      workspaceId: input.workspaceId,
      payload: { planName: input.planName, dashboardUrl: `${appUrl()}/app/${input.workspaceId}` },
    });
  }
}

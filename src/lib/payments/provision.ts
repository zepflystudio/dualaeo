import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { appUrl } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import { normalizeDomain } from '@/lib/free-check/limits';
import type { PaymentProvider, SubscriptionStatus } from '@/generated/prisma/enums';

export type PurchaseDetails = {
  planKey: string;
  email: string;
  businessName?: string;
  domain?: string;
  city?: string;
  state?: string;
  category?: string;
  leadId?: string | null;
  workspaceId?: string | null;
};

export type ProvisionInput = PurchaseDetails & {
  provider: PaymentProvider;
  /** Gateway's own id for this payment — the idempotency key. */
  providerPaymentId: string;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  amount: number;
  currency: string;
  simulated?: boolean;
};

export type ProvisionResult = {
  workspaceId: string;
  userId: string;
  paymentId: string;
  subscriptionId: string | null;
  alreadyProcessed: boolean;
};

/**
 * Turns a successful payment into a usable account. Idempotent on
 * `(provider, providerPaymentId)` — a replayed webhook returns the first
 * result rather than creating a second workspace.
 */
export async function provisionPurchase(input: ProvisionInput): Promise<ProvisionResult> {
  const existing = await prisma.payment.findUnique({
    where: {
      provider_providerId: { provider: input.provider, providerId: input.providerPaymentId },
    },
    include: { subscription: { select: { id: true } } },
  });

  if (existing?.workspaceId) {
    const membership = await prisma.membership.findFirst({
      where: { workspaceId: existing.workspaceId },
      select: { userId: true },
    });
    return {
      workspaceId: existing.workspaceId,
      userId: membership?.userId ?? '',
      paymentId: existing.id,
      subscriptionId: existing.subscription?.id ?? null,
      alreadyProcessed: true,
    };
  }

  const plan = await prisma.plan.findUnique({ where: { key: input.planKey } });
  if (!plan) throw new Error(`Unknown plan "${input.planKey}".`);

  const email = input.email.toLowerCase().trim();
  const lead = input.leadId
    ? await prisma.lead.findUnique({ where: { id: input.leadId } })
    : await prisma.lead.findFirst({ where: { email }, orderBy: { createdAt: 'desc' } });

  const businessName = input.businessName ?? lead?.businessName ?? email.split('@')[0];
  const domain = normalizeDomain(input.domain ?? lead?.domain ?? `${email.split('@')[1]}`);
  const city = input.city ?? lead?.city ?? '';
  const state = input.state ?? lead?.state ?? '';
  const category = input.category ?? lead?.category ?? 'home services';

  const user = await prisma.user.upsert({
    where: { email },
    create: { email, name: businessName, role: 'CLIENT' },
    update: {},
  });

  const workspace = await resolveWorkspace({
    workspaceId: input.workspaceId ?? null,
    domain,
    businessName,
    city,
    state,
    category,
    planId: plan.id,
    userId: user.id,
  });

  const isSubscription = plan.interval !== 'ONE_TIME';
  let subscriptionId: string | null = null;

  if (isSubscription) {
    const status: SubscriptionStatus = 'ACTIVE';
    const periodStart = new Date();
    const periodEnd = new Date(periodStart);
    if (plan.interval === 'YEARLY') periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    else periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);

    const subscription = await prisma.subscription.upsert({
      where: {
        provider_providerSubId: {
          provider: input.provider,
          providerSubId: input.providerSubscriptionId ?? input.providerPaymentId,
        },
      },
      create: {
        workspaceId: workspace.id,
        planId: plan.id,
        provider: input.provider,
        providerCustomerId: input.providerCustomerId ?? null,
        providerSubId: input.providerSubscriptionId ?? input.providerPaymentId,
        status,
        currency: input.currency,
        amount: input.amount,
        periodStart,
        periodEnd,
      },
      update: { status, periodStart, periodEnd, graceUntil: null },
    });
    subscriptionId = subscription.id;
  }

  const payment = await prisma.payment.create({
    data: {
      workspaceId: workspace.id,
      subscriptionId,
      provider: input.provider,
      providerId: input.providerPaymentId,
      kind: isSubscription ? 'subscription' : 'one_time',
      amount: input.amount,
      currency: input.currency,
      status: 'SUCCEEDED',
      email,
      meta: { planKey: plan.key, simulated: Boolean(input.simulated) },
    },
  });

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: { planId: plan.id, status: 'ACTIVE' },
  });

  if (lead && !lead.convertedWorkspaceId) {
    await prisma.lead.update({
      where: { id: lead.id },
      data: { convertedWorkspaceId: workspace.id },
    });
  }

  // The $297 audit is a one-time purchase that kicks off the full scan.
  if (!isSubscription) {
    await enqueue(
      QUEUES.fullAudit,
      { workspaceId: workspace.id, paymentId: payment.id },
      { singletonKey: `audit:${payment.id}` },
    );
  } else {
    await enqueue(
      QUEUES.weeklyScan,
      { workspaceId: workspace.id },
      { singletonKey: `weekly:${workspace.id}:onboarding` },
    );
  }

  await sendEmail({
    to: email,
    subject: isSubscription ? `Welcome to ${plan.name}` : 'Your full audit is running',
    template: isSubscription ? 'welcome' : 'audit-ready',
    workspaceId: workspace.id,
    html: isSubscription
      ? `<p>You are on ${plan.name}. Your first scan is running now, and your Monday brief starts next week.</p><p><a href="${appUrl()}/app">Open your dashboard</a></p>`
      : `<p>Your full audit is running: ${plan.promptLimit} buyer questions across every engine, plus the site audit.</p><p>We email you when it is ready, usually within the hour.</p><p><a href="${appUrl()}/app">Open your dashboard</a></p>`,
  });

  await sendEmail({
    to: email,
    subject: `Receipt — ${plan.name}`,
    template: 'payment-receipt',
    workspaceId: workspace.id,
    html: `<p>Thanks — we received ${input.currency.toUpperCase()} ${input.amount.toFixed(2)} for ${plan.name}.</p><p>Reference: ${input.providerPaymentId}</p>`,
  });

  await writeAuditLog({
    actorId: null,
    action: 'payment.provisioned',
    entity: 'Payment',
    entityId: payment.id,
    diff: {
      planKey: plan.key,
      workspaceId: workspace.id,
      provider: input.provider,
      amount: input.amount,
    },
  });

  return {
    workspaceId: workspace.id,
    userId: user.id,
    paymentId: payment.id,
    subscriptionId,
    alreadyProcessed: false,
  };
}

async function resolveWorkspace(input: {
  workspaceId: string | null;
  domain: string;
  businessName: string;
  city: string;
  state: string;
  category: string;
  planId: string;
  userId: string;
}) {
  if (input.workspaceId) {
    const found = await prisma.workspace.findUnique({ where: { id: input.workspaceId } });
    if (found) {
      await ensureMembership(found.id, input.userId);
      return found;
    }
  }

  const byDomain = await prisma.workspace.findFirst({ where: { domain: input.domain } });
  if (byDomain) {
    await ensureMembership(byDomain.id, input.userId);
    return byDomain;
  }

  const workspace = await prisma.workspace.create({
    data: {
      name: input.businessName,
      domain: input.domain,
      brandNames: [input.businessName],
      city: input.city,
      state: input.state,
      category: input.category,
      planId: input.planId,
      status: 'ACTIVE',
      memberships: { create: { userId: input.userId, role: 'OWNER' } },
    },
  });
  return workspace;
}

async function ensureMembership(workspaceId: string, userId: string): Promise<void> {
  if (!userId) return;
  await prisma.membership.upsert({
    where: { userId_workspaceId: { userId, workspaceId } },
    create: { userId, workspaceId, role: 'OWNER' },
    update: {},
  });
}

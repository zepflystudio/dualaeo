'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { SUPPORTED_CURRENCIES } from '@/lib/markets';
import { applyPlanToSubscribers, migrateSubscribers, syncPlanPrices } from '@/lib/payments/manage';
import { PRICING_TAG } from '@/lib/pricing';
import { requireRole } from '@/lib/session';

/**
 * Plans & Features editor (spec 13.4). Everything the pricing page, checkout
 * and entitlements read is edited here, and every save revalidates `pricing`.
 */

export type CatalogResult = { ok: boolean; message: string };

function done(message: string): CatalogResult {
  revalidateTag(PRICING_TAG);
  revalidatePath('/admin/plans');
  revalidatePath('/pricing');
  return { ok: true, message };
}

function fail(error: unknown, fallback: string): CatalogResult {
  return { ok: false, message: error instanceof Error ? error.message : fallback };
}

const slug = z.string().trim().min(2).max(40).regex(/^[a-z0-9-]+$/, 'Lower-case letters, numbers and dashes only.');

const planSchema = z.object({
  planId: z.string().min(1).optional(),
  key: slug,
  name: z.string().trim().min(2).max(80),
  tagline: z.string().trim().max(160).default(''),
  description: z.string().trim().max(600).default(''),
  badge: z.string().trim().max(40).default(''),
  kind: z.enum(['ONE_TIME', 'RECURRING']),
  group: z.enum(['DIY', 'DONE_FOR_YOU', 'AUDIT']),
  ctaLabel: z.string().trim().min(2).max(40).default('Start now'),
  trialDays: z.coerce.number().int().min(0).max(90).default(0),
  isPublic: z.boolean().default(true),
  selfServe: z.boolean().default(true),
  bookCall: z.boolean().default(false),
  annualEnabled: z.boolean().default(true),
  active: z.boolean().default(true),
});

export async function savePlanAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = planSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the plan fields.' };
  const { planId, badge, ...data } = parsed.data;

  try {
    const plan = planId
      ? await prisma.plan.update({ where: { id: planId }, data: { ...data, badge: badge || null } })
      : await prisma.plan.create({
          data: {
            ...data,
            badge: badge || null,
            sortOrder: (await prisma.plan.count()) + 1,
          },
        });
    await writeAuditLog({
      actorId: admin.id,
      action: planId ? 'plan.update' : 'plan.create',
      entity: 'Plan',
      entityId: plan.id,
      diff: { ...data, badge },
    });
    return done(`${plan.name} saved.`);
  } catch (error) {
    return fail(error, 'Could not save the plan.');
  }
}

export async function reorderPlansAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ planIds: z.array(z.string().min(1)).min(1).max(50) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid order.' };
  await prisma.$transaction(
    parsed.data.planIds.map((id, index) => prisma.plan.update({ where: { id }, data: { sortOrder: index + 1 } })),
  );
  await writeAuditLog({ actorId: admin.id, action: 'plan.reorder', entity: 'Plan', entityId: 'all', diff: { order: parsed.data.planIds } });
  return done('Order saved.');
}

const priceSchema = z.object({
  planId: z.string().min(1),
  prices: z
    .array(
      z.object({
        id: z.string().min(1).optional(),
        currency: z.enum(SUPPORTED_CURRENCIES),
        interval: z.enum(['MONTH', 'YEAR', 'ONCE']),
        amount: z.coerce.number().min(0).max(1_000_000),
        billingMode: z.enum(['SUBSCRIPTION', 'PAYMENT_LINK']),
        active: z.boolean(),
      }),
    )
    .max(60),
});

/**
 * Saves per-currency prices. Gateway plans are immutable, so a changed amount
 * drops the stored Razorpay/Stripe id: the next sync creates a new one and
 * existing subscribers stay on the old price until "Migrate subscribers".
 */
export async function savePricesAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = priceSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the prices.' };

  try {
    let changed = 0;
    for (const row of parsed.data.prices) {
      const existing = row.id
        ? await prisma.planPrice.findUnique({ where: { id: row.id } })
        : await prisma.planPrice.findUnique({
            where: { planId_currency_interval: { planId: parsed.data.planId, currency: row.currency, interval: row.interval } },
          });
      const amountChanged = existing ? Number(existing.amount) !== row.amount : true;
      if (existing) {
        if (!amountChanged && existing.billingMode === row.billingMode && existing.active === row.active) continue;
        await prisma.planPrice.update({
          where: { id: existing.id },
          data: {
            amount: row.amount,
            billingMode: row.billingMode,
            active: row.active,
            ...(amountChanged ? { razorpayPlanId: null, stripePriceId: null } : {}),
          },
        });
      } else {
        await prisma.planPrice.create({
          data: {
            planId: parsed.data.planId,
            currency: row.currency,
            interval: row.interval,
            amount: row.amount,
            billingMode: row.billingMode,
            active: row.active,
          },
        });
      }
      changed += 1;
    }
    await writeAuditLog({
      actorId: admin.id,
      action: 'plan.prices',
      entity: 'Plan',
      entityId: parsed.data.planId,
      diff: { prices: parsed.data.prices },
    });
    return done(changed === 0 ? 'No price changes.' : `${changed} price${changed === 1 ? '' : 's'} saved.`);
  } catch (error) {
    return fail(error, 'Could not save the prices.');
  }
}

export async function syncPricesAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ planId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };
  try {
    const synced = await syncPlanPrices(parsed.data.planId, 'RAZORPAY');
    await writeAuditLog({ actorId: admin.id, action: 'plan.sync_razorpay', entity: 'Plan', entityId: parsed.data.planId, diff: { synced } });
    return done(synced === 0 ? 'Every recurring price already has a Razorpay plan.' : `Created ${synced} Razorpay plan${synced === 1 ? '' : 's'}.`);
  } catch (error) {
    return fail(error, 'Razorpay sync failed.');
  }
}

export async function migrateSubscribersAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ priceId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };
  try {
    const moved = await migrateSubscribers(parsed.data.priceId);
    await writeAuditLog({ actorId: admin.id, action: 'plan.migrate_subscribers', entity: 'PlanPrice', entityId: parsed.data.priceId, diff: { moved } });
    return done(`${moved} subscriber${moved === 1 ? '' : 's'} move to the new price at their next renewal.`);
  } catch (error) {
    return fail(error, 'Could not migrate subscribers.');
  }
}

const cellSchema = z.object({
  planId: z.string().min(1),
  featureKey: z.string().min(1),
  enabled: z.boolean(),
  limitValue: z.number().int().min(0).max(1_000_000).nullable(),
  textValue: z.string().max(80).nullable(),
  highlight: z.boolean(),
});

const matrixSchema = z.object({
  cells: z.array(cellSchema).max(2000),
  /** Default: at their next renewal (spec 13.4). */
  scope: z.enum(['renewal', 'now']).default('renewal'),
});

/** Saves the plan × feature matrix. "now" rewrites the snapshot of every live subscriber on the changed plans. */
export async function saveMatrixAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = matrixSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the matrix.' };

  try {
    const touched = new Set<string>();
    for (const cell of parsed.data.cells) {
      const existing = await prisma.planFeature.findUnique({
        where: { planId_featureKey: { planId: cell.planId, featureKey: cell.featureKey } },
      });
      const same =
        existing &&
        existing.enabled === cell.enabled &&
        existing.limitValue === cell.limitValue &&
        existing.textValue === cell.textValue &&
        existing.highlight === cell.highlight;
      if (same || (!existing && !cell.enabled)) continue;

      await prisma.planFeature.upsert({
        where: { planId_featureKey: { planId: cell.planId, featureKey: cell.featureKey } },
        create: cell,
        update: { enabled: cell.enabled, limitValue: cell.limitValue, textValue: cell.textValue, highlight: cell.highlight },
      });
      touched.add(cell.planId);
    }

    let applied = 0;
    if (parsed.data.scope === 'now') {
      for (const planId of touched) applied += await applyPlanToSubscribers(planId);
    }
    await writeAuditLog({
      actorId: admin.id,
      action: 'plan.features',
      entity: 'Plan',
      entityId: [...touched].join(',') || 'none',
      diff: { scope: parsed.data.scope, plans: touched.size, applied },
    });
    return done(
      touched.size === 0
        ? 'No feature changes.'
        : parsed.data.scope === 'now'
          ? `Saved and applied to ${applied} live subscriber${applied === 1 ? '' : 's'}.`
          : 'Saved. Existing subscribers get the change at their next renewal.',
    );
  } catch (error) {
    return fail(error, 'Could not save the features.');
  }
}

const featureSchema = z.object({
  key: z.string().trim().min(2).max(40).regex(/^[a-z0-9_]+$/, 'Lower-case letters, numbers and underscores only.'),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).default(''),
  kind: z.enum(['BOOLEAN', 'LIMIT', 'TEXT']),
  unit: z.string().trim().max(40).default(''),
  group: z.enum(['Tracking', 'Fixes', 'Done-for-you', 'Reports', 'Team', 'Support']),
  metered: z.boolean().default(false),
  showOnPricing: z.boolean().default(true),
});

export async function addFeatureAction(input: unknown): Promise<CatalogResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = featureSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the feature fields.' };
  try {
    const last = await prisma.feature.aggregate({ _max: { sortOrder: true } });
    const feature = await prisma.feature.create({
      data: { ...parsed.data, unit: parsed.data.unit || null, sortOrder: (last._max.sortOrder ?? 0) + 10 },
    });
    await writeAuditLog({ actorId: admin.id, action: 'feature.create', entity: 'Feature', entityId: feature.key, diff: parsed.data });
    return done(`${feature.name} added. Tick it on the plans that include it.`);
  } catch (error) {
    return fail(error, 'Could not add the feature.');
  }
}

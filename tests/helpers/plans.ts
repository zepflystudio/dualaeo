import { prisma } from '@/lib/db';
import { FEATURES, type Cell } from '../../prisma/catalog';
import type { BillingInterval, PlanGroup, PlanKind } from '@/generated/prisma/enums';

/** Makes sure every catalogue feature row exists (a fresh test DB may not be seeded). */
export async function ensureFeatures(): Promise<void> {
  for (const [index, feature] of FEATURES.entries()) {
    await prisma.feature.upsert({
      where: { key: feature.key },
      create: {
        key: feature.key,
        name: feature.name,
        kind: feature.kind,
        unit: feature.unit ?? null,
        group: feature.group,
        metered: feature.metered ?? false,
        sortOrder: (index + 1) * 10,
      },
      update: {},
    });
  }
}

/** A throwaway plan with exactly the given features (anything left out is not included). */
export async function createTestPlan(input: {
  key: string;
  name?: string;
  kind?: PlanKind;
  group?: PlanGroup;
  features: Record<string, Cell>;
  prices?: { currency: string; interval: BillingInterval; amount: number }[];
}) {
  await ensureFeatures();
  return prisma.plan.create({
    data: {
      key: input.key,
      name: input.name ?? input.key,
      kind: input.kind ?? 'RECURRING',
      group: input.group ?? 'DONE_FOR_YOU',
      features: {
        create: Object.entries(input.features).map(([featureKey, cell]) => ({
          featureKey,
          enabled: cell !== false,
          limitValue: typeof cell === 'number' ? cell : null,
          textValue: typeof cell === 'string' ? cell : null,
        })),
      },
      prices: { create: input.prices ?? [] },
    },
  });
}

/** Industry row by slug, created on the fly so suites do not depend on the seed. */
export async function testIndustry(slug = 'roofing', isLocal = true) {
  return prisma.industry.upsert({
    where: { slug },
    create: { slug, name: slug[0].toUpperCase() + slug.slice(1), isLocal },
    update: {},
  });
}

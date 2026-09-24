import 'dotenv/config';
import { prisma, disconnectPrisma } from '../src/lib/db';
import { SETTING_KEYS } from '../src/lib/settings';
import {
  FEATURES,
  INDUSTRIES,
  MARKETS,
  PLANS,
  industryTemplates,
  priceSeeds,
} from './catalog';
import { FREE_CHECK_DEFAULTS } from '../src/lib/free-check/settings';

const SEED_ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || 'owner@example.com';

const ENGINES = [
  {
    key: 'chatgpt',
    displayName: 'ChatGPT',
    provider: 'openrouter',
    model: 'openai/gpt-4o-mini',
    weight: 3,
    supportsCitations: false,
    sortOrder: 1,
  },
  {
    key: 'claude',
    displayName: 'Claude',
    provider: 'openrouter',
    model: 'anthropic/claude-3.5-sonnet',
    weight: 2,
    supportsCitations: false,
    sortOrder: 2,
  },
  {
    key: 'gemini',
    displayName: 'Gemini',
    provider: 'openrouter',
    model: 'google/gemini-2.0-flash-001',
    weight: 2,
    supportsCitations: false,
    sortOrder: 3,
  },
  {
    key: 'perplexity',
    displayName: 'Perplexity',
    provider: 'perplexity',
    model: 'sonar',
    weight: 2,
    supportsCitations: true,
    sortOrder: 4,
  },
  {
    key: 'google_ai_overviews',
    displayName: 'Google AI Overviews',
    provider: 'dataforseo',
    model: 'ai_overview',
    weight: 3,
    supportsCitations: true,
    sortOrder: 5,
  },
];

const MODEL_PRICES = [
  { provider: 'openrouter', model: 'openai/gpt-4o-mini', inputPer1M: 0.15, outputPer1M: 0.6 },
  {
    provider: 'openrouter',
    model: 'anthropic/claude-3.5-sonnet',
    inputPer1M: 3,
    outputPer1M: 15,
  },
  {
    provider: 'openrouter',
    model: 'google/gemini-2.0-flash-001',
    inputPer1M: 0.1,
    outputPer1M: 0.4,
  },
  { provider: 'perplexity', model: 'sonar', inputPer1M: 1, outputPer1M: 1, perRequest: 0.005 },
  { provider: 'dataforseo', model: 'ai_overview', per1kRequests: 2 },
  { provider: 'anthropic', model: 'claude-sonnet-5', inputPer1M: 3, outputPer1M: 15 },
];

const DEMO_WORKSPACES = [
  {
    name: 'Summit Roofing',
    domain: 'summitroofing.example.com',
    city: 'Austin',
    region: 'TX',
    industry: 'roofing',
    brandNames: ['Summit Roofing', 'Summit Roofing & Exteriors'],
    planKey: 'growth',
    competitors: ['Lone Star Roofers', 'Texas Peak Roofing', 'Hill Country Exteriors'],
  },
  {
    name: 'BlueFlame HVAC',
    domain: 'blueflamehvac.example.com',
    city: 'Phoenix',
    region: 'AZ',
    industry: 'hvac',
    brandNames: ['BlueFlame HVAC', 'Blue Flame Heating & Air'],
    planKey: 'dominate',
    competitors: ['Desert Air Pros', 'Valley Comfort Systems', 'Sun City Cooling'],
  },
  {
    name: 'Rapid Response Plumbing',
    domain: 'rapidplumbing.example.com',
    city: 'Charlotte',
    region: 'NC',
    industry: 'plumbing',
    brandNames: ['Rapid Response Plumbing'],
    planKey: 'growth',
    competitors: ['Queen City Plumbers', 'Carolina Drain Co', 'Piedmont Pipeworks'],
  },
];

/** Demo prompts: the first six templates of the demo's industry, placed in its city. */
function demoPrompts(demo: (typeof DEMO_WORKSPACES)[number]): string[] {
  const industry = INDUSTRIES.find((row) => row.slug === demo.industry);
  if (!industry) return [];
  return industryTemplates(industry)
    .slice(0, 6)
    .map((template) => template.replaceAll('{place}', `${demo.city}, ${demo.region}`));
}

/** Deterministic pseudo-random so reseeding produces the same demo history. */
function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

async function seedUsers(demo: boolean) {
  // In production the owner comes only from SEED_ADMIN_EMAIL; never a placeholder address.
  if (!process.env.SEED_ADMIN_EMAIL && process.env.NODE_ENV === 'production') {
    return { admin: null, team: [] };
  }
  const admin = await prisma.user.upsert({
    where: { email: SEED_ADMIN_EMAIL },
    create: {
      email: SEED_ADMIN_EMAIL,
      name: 'Platform Owner',
      role: 'SUPER_ADMIN',
      emailVerified: true,
    },
    update: { role: 'SUPER_ADMIN', emailVerified: true },
  });

  // A password, so the owner can sign in on a fresh deploy without waiting for
  // an email link. Better Auth owns the hash format.
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminPassword && adminPassword.length >= 8) {
    const { getAuth } = await import('../src/lib/auth');
    const context = await (await getAuth()).$context;
    const password = await context.password.hash(adminPassword);
    const existing = await prisma.account.findFirst({
      where: { userId: admin.id, providerId: 'credential' },
      select: { id: true },
    });
    if (existing) {
      await prisma.account.update({ where: { id: existing.id }, data: { password } });
    } else {
      await prisma.account.create({
        data: { userId: admin.id, accountId: admin.id, providerId: 'credential', password },
      });
    }
  }

  const team = !demo ? [] : await Promise.all(
    [
      { email: 'maya@team.example.com', name: 'Maya Chen' },
      { email: 'devon@team.example.com', name: 'Devon Ruiz' },
    ].map((user) =>
      prisma.user.upsert({
        where: { email: user.email },
        create: { ...user, role: 'TEAM', emailVerified: true },
        update: { role: 'TEAM' },
      }),
    ),
  );

  return { admin, team };
}

/**
 * Plans, features and prices. Outside production (or with --reset-catalog) the
 * seed resets them to the spec defaults; in production it only fills gaps, so
 * re-running it never undoes an admin's edits.
 */
async function seedCatalog(reset: boolean) {
  for (const [index, feature] of FEATURES.entries()) {
    const data = {
      name: feature.name,
      description: feature.description ?? '',
      kind: feature.kind,
      unit: feature.unit ?? null,
      group: feature.group,
      metered: feature.metered ?? false,
      deliveryMetric: feature.deliveryMetric ?? null,
      sortOrder: (index + 1) * 10,
    };
    await prisma.feature.upsert({
      where: { key: feature.key },
      create: { key: feature.key, ...data },
      update: reset ? data : {},
    });
  }

  for (const seed of PLANS) {
    const data = {
      name: seed.name,
      tagline: seed.tagline,
      description: seed.description,
      kind: seed.kind,
      group: seed.group,
      badge: seed.badge ?? null,
      isPublic: seed.isPublic,
      ctaLabel: seed.ctaLabel,
      selfServe: seed.selfServe,
      bookCall: seed.bookCall,
      annualEnabled: seed.annualEnabled,
      sortOrder: seed.sortOrder,
      active: true,
    };
    const plan = await prisma.plan.upsert({
      where: { key: seed.key },
      create: { key: seed.key, ...data },
      update: reset ? data : {},
    });

    for (const feature of FEATURES) {
      const cell = seed.features[feature.key];
      if (cell === undefined) {
        if (reset) await prisma.planFeature.deleteMany({ where: { planId: plan.id, featureKey: feature.key } });
        continue;
      }
      const value = {
        enabled: cell !== false,
        limitValue: typeof cell === 'number' ? cell : null,
        textValue: typeof cell === 'string' ? cell : null,
      };
      await prisma.planFeature.upsert({
        where: { planId_featureKey: { planId: plan.id, featureKey: feature.key } },
        create: { planId: plan.id, featureKey: feature.key, ...value },
        update: reset ? value : {},
      });
    }
  }

  const planIds = new Map(
    (await prisma.plan.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]),
  );
  for (const price of priceSeeds()) {
    const planId = planIds.get(price.planKey);
    if (!planId) continue;
    await prisma.planPrice.upsert({
      where: { planId_currency_interval: { planId, currency: price.currency, interval: price.interval } },
      create: { planId, currency: price.currency, interval: price.interval, amount: price.amount },
      update: reset ? { amount: price.amount, active: true } : {},
    });
  }
}

async function seedMarkets() {
  for (const market of MARKETS) {
    const { cities, ...data } = market;
    await prisma.market.upsert({ where: { code: market.code }, create: data, update: {} });
    for (const [priority, city] of cities.entries()) {
      await prisma.marketCity.upsert({
        where: { marketCode_slug: { marketCode: market.code, slug: city.slug } },
        create: { marketCode: market.code, ...city, priority: cities.length - priority },
        update: {},
      });
    }
  }
}

async function seedIndustries(reset: boolean) {
  for (const [index, industry] of INDUSTRIES.entries()) {
    const data = {
      name: industry.name,
      isLocal: industry.isLocal,
      schemaTypes: industry.schemaTypes,
      promptTemplates: industryTemplates(industry),
      sortOrder: index + 1,
    };
    const existing = await prisma.industry.findUnique({ where: { slug: industry.slug } });
    if (!existing) {
      await prisma.industry.create({ data: { slug: industry.slug, ...data } });
      continue;
    }
    // Legacy rows from the V2 migration have no templates yet; fill them in.
    const isLegacy = Array.isArray(existing.promptTemplates) && existing.promptTemplates.length === 0;
    if (reset || isLegacy) await prisma.industry.update({ where: { id: existing.id }, data });
  }
}

async function seedSiteSetting() {
  await prisma.siteSetting.upsert({ where: { id: 'default' }, create: { id: 'default' }, update: {} });
}

/** V1 URLs that moved (CHANGE_GLOBAL item 5): keep their links working. */
async function seedRedirects() {
  const moved: [string, string][] = [
    ['/aeo-for-roofers', '/ai-seo-for/roofers'],
    ['/aeo-for-hvac', '/ai-seo-for/hvac-companies'],
    ['/aeo-for-plumbers', '/ai-seo-for/plumbers'],
    ['/alternatives/otterly', '/alternatives/otterly-ai'],
    ['/alternatives/hubspot-aeo', '/alternatives/hubspot-aeo-grader'],
    ['/alternatives/airix', '/alternatives'],
  ];
  for (const [from, to] of moved) {
    await prisma.redirect.upsert({ where: { from }, create: { from, to, code: 301 }, update: {} });
  }
}

async function seedEngines() {
  for (const engine of ENGINES) {
    await prisma.engine.upsert({
      where: { key: engine.key },
      create: engine,
      update: engine,
    });
  }
}

async function seedModelPrices() {
  for (const price of MODEL_PRICES) {
    const existing = await prisma.modelPrice.findFirst({
      where: { provider: price.provider, model: price.model, effectiveTo: null },
    });
    if (existing) continue;
    await prisma.modelPrice.create({
      data: {
        provider: price.provider,
        model: price.model,
        inputPer1M: price.inputPer1M ?? 0,
        outputPer1M: price.outputPer1M ?? 0,
        perRequest: price.perRequest ?? 0,
        per1kRequests: price.per1kRequests ?? 0,
      },
    });
  }
}

async function seedSpendCaps() {
  // Postgres treats NULLs as distinct, so platform-wide caps (workspaceId null)
  // cannot be reached through the compound unique — look them up explicitly.
  const globals: Array<{ scope: 'GLOBAL_DAILY' | 'FREE_CHECK_DAILY' | 'TOOLS_DAILY' | 'SEED_SCAN'; limitUsd: number }> = [
    { scope: 'GLOBAL_DAILY', limitUsd: 30 },
    { scope: 'FREE_CHECK_DAILY', limitUsd: 10 },
    { scope: 'TOOLS_DAILY', limitUsd: 2 },
    { scope: 'SEED_SCAN', limitUsd: 5 },
  ];
  for (const cap of globals) {
    const existing = await prisma.spendCap.findFirst({
      where: { scope: cap.scope, workspaceId: null },
    });
    if (existing) continue;
    await prisma.spendCap.create({
      data: { scope: cap.scope, limitUsd: cap.limitUsd, action: 'BLOCK' },
    });
  }
}

async function seedSettings() {
  const defaults: Array<[string, unknown]> = [
    [SETTING_KEYS.defaultGatewayByCurrency, { default: 'RAZORPAY' }],
    [SETTING_KEYS.shopifyEnabled, false],
    [SETTING_KEYS.freeCheck, FREE_CHECK_DEFAULTS],
  ];
  // V2 moved every currency to Razorpay; replace the V1 default only if nobody changed it.
  const routing = await prisma.appSetting.findUnique({ where: { key: SETTING_KEYS.defaultGatewayByCurrency } });
  const legacy = routing?.valueJson as Record<string, string> | undefined;
  if (legacy && legacy.usd === 'STRIPE' && legacy.inr === 'RAZORPAY' && Object.keys(legacy).length === 2) {
    await prisma.appSetting.update({
      where: { key: SETTING_KEYS.defaultGatewayByCurrency },
      data: { valueJson: { default: 'RAZORPAY' } },
    });
  }

  for (const [key, valueJson] of defaults) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, valueJson: valueJson as object },
      update: {},
    });
  }
}

async function seedDemoWorkspaces(teamUserIds: string[]) {
  const plans = await prisma.plan.findMany({
    select: { id: true, key: true, prices: { where: { currency: 'USD', interval: 'MONTH' } } },
  });
  const planByKey = new Map(plans.map((p) => [p.key, p]));
  const engines = await prisma.engine.findMany({ orderBy: { sortOrder: 'asc' } });

  for (const [index, demo] of DEMO_WORKSPACES.entries()) {
    const plan = planByKey.get(demo.planKey);
    const industry = await prisma.industry.findUnique({ where: { slug: demo.industry } });
    const existing = await prisma.workspace.findFirst({ where: { domain: demo.domain } });
    if (existing) continue;

    const ownerEmail = `owner@${demo.domain}`;
    const owner = await prisma.user.upsert({
      where: { email: ownerEmail },
      create: { email: ownerEmail, name: `${demo.name} Owner`, role: 'CLIENT', emailVerified: true },
      update: {},
    });

    const workspace = await prisma.workspace.create({
      data: {
        name: demo.name,
        domain: demo.domain,
        brandNames: demo.brandNames,
        country: 'US',
        region: demo.region,
        city: demo.city,
        isLocalBusiness: true,
        industryId: industry?.id ?? null,
        planId: plan?.id ?? null,
        status: 'ACTIVE',
        assignedTeamUserId: teamUserIds[index % teamUserIds.length],
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
        prompts: {
          create: demoPrompts(demo).map((text) => ({
            text,
            intent: 'hire',
            source: 'AUTO' as const,
          })),
        },
        competitors: {
          create: demo.competitors.map((name, i) => ({
            name,
            domain: `${name.toLowerCase().replace(/[^a-z]+/g, '')}.example.com`,
            mentionCount: 18 - i * 5,
          })),
        },
        spendCaps: {
          create: {
            scope: 'WORKSPACE_MONTHLY' as const,
            limitUsd: Number(plan?.prices[0]?.amount ?? 997) * 0.25,
            action: 'BLOCK' as const,
          },
        },
      },
    });

    await seedScanHistory(workspace.id, demo, engines, index);
  }
}

type EngineRow = { id: string; key: string; displayName: string; model: string; provider: string };

async function seedScanHistory(
  workspaceId: string,
  demo: (typeof DEMO_WORKSPACES)[number],
  engines: EngineRow[],
  seedOffset: number,
) {
  const prompts = await prisma.prompt.findMany({ where: { workspaceId } });
  const random = seededRandom(1_000 + seedOffset * 97);

  for (let week = 5; week >= 0; week -= 1) {
    const startedAt = new Date(Date.now() - week * 7 * 24 * 60 * 60 * 1000);
    const finishedAt = new Date(startedAt.getTime() + 4 * 60 * 1000);
    // Visibility trends upward over the six weeks of demo history.
    const baseMentionRate = 0.18 + (5 - week) * 0.07;

    const run = await prisma.scanRun.create({
      data: {
        workspaceId,
        kind: 'WEEKLY',
        status: 'COMPLETED',
        startedAt,
        finishedAt,
        createdAt: startedAt,
      },
    });

    let mentions = 0;
    let total = 0;
    let costUsd = 0;

    for (const prompt of prompts) {
      for (const engine of engines) {
        const mentioned = random() < baseMentionRate;
        const position = mentioned ? 1 + Math.floor(random() * 4) : null;
        const cost = Number((0.0009 + random() * 0.0025).toFixed(6));
        costUsd += cost;
        total += 1;
        if (mentioned) mentions += 1;

        await prisma.scanResult.create({
          data: {
            scanRunId: run.id,
            engineId: engine.id,
            promptId: prompt.id,
            promptText: prompt.text,
            mentioned,
            position,
            sentiment: mentioned ? (random() < 0.8 ? 'POSITIVE' : 'NEUTRAL') : 'ABSENT',
            competitors: demo.competitors.slice(0, 2 + Math.floor(random() * 2)),
            citations: engine.key === 'perplexity' ? [`https://${demo.domain}/`] : [],
            excerpt: mentioned
              ? `${demo.brandNames[0]} is frequently recommended for ${demo.industry} work in ${demo.city}.`
              : `Top picks in ${demo.city}: ${demo.competitors.slice(0, 3).join(', ')}.`,
            cacheKey: `seed:${run.id}:${engine.key}:${prompt.id}`,
            costUsd: cost,
            createdAt: startedAt,
          },
        });

        await prisma.costLog.create({
          data: {
            workspaceId,
            jobId: run.id,
            provider: engine.provider,
            model: engine.model,
            inputTokens: 380 + Math.floor(random() * 200),
            outputTokens: 240 + Math.floor(random() * 300),
            requests: 1,
            costUsd: cost,
            kind: 'SCAN',
            createdAt: startedAt,
          },
        });
      }
    }

    const score = Math.round((mentions / Math.max(1, total)) * 100);
    await prisma.scanRun.update({
      where: { id: run.id },
      data: { score, costUsd: Number(costUsd.toFixed(6)) },
    });

    await prisma.siteAudit.create({
      data: {
        scanRunId: run.id,
        robotsBlocks: week > 2 ? ['GPTBot disallowed in robots.txt'] : [],
        schemaFound: ['LocalBusiness', ...(week > 3 ? [] : ['FAQPage'])],
        llmsTxt: week <= 1,
        headings: [`${demo.industry} services in ${demo.city}`, 'Service area', 'Reviews'],
        findings:
          week > 2
            ? [
                { severity: 'high', title: 'AI crawlers blocked in robots.txt' },
                { severity: 'medium', title: 'No FAQPage schema on service pages' },
              ]
            : [{ severity: 'low', title: 'Add more city-specific proof points' }],
        score: 40 + (5 - week) * 9,
        createdAt: startedAt,
      },
    });
  }
}

async function seedGrowthTabs() {
  // Playbook seeds for the growth tabs (spec 14, docs/playbooks/README.md).
  const { seedGrowth } = await import('../src/lib/growth/seed');
  const { ensureManualLaunchItems } = await import('../src/lib/growth/launch');
  const counts = await seedGrowth();
  await ensureManualLaunchItems();
  return counts;
}

async function main() {
  console.log('Seeding…');
  const production = process.env.NODE_ENV === 'production';
  const reset = !production || process.argv.includes('--reset-catalog');
  const demo = !production || process.argv.includes('--demo');

  const { admin, team } = await seedUsers(demo);
  await seedEngines();
  await seedCatalog(reset);
  await seedMarkets();
  await seedIndustries(reset);
  await seedSiteSetting();
  await seedRedirects();
  await seedModelPrices();
  await seedSpendCaps();
  await seedSettings();
  await seedGrowthTabs();
  if (demo) await seedDemoWorkspaces(team.map((t) => t.id));

  const counts = {
    users: await prisma.user.count(),
    plans: await prisma.plan.count(),
    features: await prisma.planFeature.count(),
    prices: await prisma.planPrice.count(),
    markets: await prisma.market.count(),
    industries: await prisma.industry.count(),
    engines: await prisma.engine.count(),
    workspaces: await prisma.workspace.count(),
    scanRuns: await prisma.scanRun.count(),
    scanResults: await prisma.scanResult.count(),
    costLogs: await prisma.costLog.count(),
  };
  console.log(`Super admin: ${admin?.email ?? '(set SEED_ADMIN_EMAIL to create one)'}`);
  console.table(counts);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectPrisma();
  });

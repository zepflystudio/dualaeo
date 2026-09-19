import 'dotenv/config';
import { prisma, disconnectPrisma } from '../src/lib/db';
import { SETTING_KEYS } from '../src/lib/settings';
import type { Prisma } from '../src/generated/prisma/client';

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
    state: 'TX',
    category: 'roofing',
    brandNames: ['Summit Roofing', 'Summit Roofing & Exteriors'],
    planKey: 'growth',
    competitors: ['Lone Star Roofers', 'Texas Peak Roofing', 'Hill Country Exteriors'],
  },
  {
    name: 'BlueFlame HVAC',
    domain: 'blueflamehvac.example.com',
    city: 'Phoenix',
    state: 'AZ',
    category: 'hvac',
    brandNames: ['BlueFlame HVAC', 'Blue Flame Heating & Air'],
    planKey: 'dominate',
    competitors: ['Desert Air Pros', 'Valley Comfort Systems', 'Sun City Cooling'],
  },
  {
    name: 'Rapid Response Plumbing',
    domain: 'rapidplumbing.example.com',
    city: 'Charlotte',
    state: 'NC',
    category: 'plumbing',
    brandNames: ['Rapid Response Plumbing'],
    planKey: 'growth',
    competitors: ['Queen City Plumbers', 'Carolina Drain Co', 'Piedmont Pipeworks'],
  },
];

const PROMPT_TEMPLATES = [
  'best {category} company in {city} {state}',
  'who should I call for emergency {category} in {city}',
  'top rated {category} contractors near {city} {state}',
  'affordable {category} repair {city}',
  '{category} company with best reviews in {city}',
  'who does same day {category} service in {city} {state}',
];

/** Deterministic pseudo-random so reseeding produces the same demo history. */
function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

async function seedUsers() {
  const admin = await prisma.user.upsert({
    where: { email: SEED_ADMIN_EMAIL },
    create: {
      email: SEED_ADMIN_EMAIL,
      name: 'Platform Owner',
      role: 'SUPER_ADMIN',
      emailVerified: true,
    },
    update: { role: 'SUPER_ADMIN' },
  });

  const team = await Promise.all(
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

async function seedPlans() {
  const engines = await prisma.engine.findMany({ select: { id: true, key: true } });
  const byKey = new Map(engines.map((e) => [e.key, e.id]));
  const ids = (keys: string[]) => keys.map((k) => byKey.get(k)).filter((v): v is string => !!v);

  const plans: Prisma.PlanCreateInput[] = [
    {
      key: 'free',
      name: 'Free AI Visibility Check',
      description: 'The free teaser: 5 buyer questions across 3 engines plus an on-site audit.',
      priceUsd: 0,
      priceInr: 0,
      interval: 'ONE_TIME',
      promptLimit: 5,
      engineIds: ids(['chatgpt', 'perplexity', 'google_ai_overviews']),
      scanFrequency: 'ONCE',
      contentCredits: 0,
      locations: 1,
      sortOrder: 0,
      features: [
        '5 buyer questions × 3 AI engines',
        'Visibility score and competitor names',
        'On-site AI-readiness audit',
        'Fix plan preview',
      ],
    },
    {
      key: 'audit',
      name: 'Full Audit',
      description: 'One-time deep audit: 50 prompts across 5 engines and a 90-day plan.',
      priceUsd: 297,
      priceInr: 24900,
      interval: 'ONE_TIME',
      promptLimit: 50,
      engineIds: ids(['chatgpt', 'claude', 'gemini', 'perplexity', 'google_ai_overviews']),
      scanFrequency: 'ONCE',
      contentCredits: 0,
      locations: 1,
      sortOrder: 1,
      features: [
        '50 buyer prompts × 5 AI engines',
        'Competitor gap analysis with cited sources',
        'On-site AI-readiness audit',
        '90-day fix plan (PDF + dashboard)',
      ],
    },
    {
      key: 'growth',
      name: 'Growth',
      description: 'Weekly tracking plus done-for-you fixes and content.',
      priceUsd: 997,
      priceInr: 82900,
      interval: 'MONTHLY',
      promptLimit: 50,
      engineIds: ids(['chatgpt', 'claude', 'gemini', 'perplexity', 'google_ai_overviews']),
      scanFrequency: 'WEEKLY',
      contentCredits: 4,
      locations: 1,
      sortOrder: 2,
      features: [
        'Weekly tracking across 5 engines',
        'Monday brief email',
        'Schema, FAQ and llms.txt done for you',
        '4 content pieces per month',
        'Google Business Profile posts',
        'Monthly report · 1 location',
      ],
    },
    {
      key: 'dominate',
      name: 'Dominate',
      description: 'Everything in Growth plus off-site work and 3 locations.',
      priceUsd: 1997,
      priceInr: 165900,
      interval: 'MONTHLY',
      promptLimit: 100,
      engineIds: ids(['chatgpt', 'claude', 'gemini', 'perplexity', 'google_ai_overviews']),
      scanFrequency: 'WEEKLY',
      contentCredits: 8,
      locations: 3,
      sortOrder: 3,
      features: [
        'Everything in Growth',
        'Off-site tasks: listings and citation outreach',
        '8 content pieces per month',
        '3 locations',
      ],
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { key: plan.key },
      create: plan,
      update: {
        name: plan.name,
        description: plan.description,
        priceUsd: plan.priceUsd,
        priceInr: plan.priceInr,
        interval: plan.interval,
        promptLimit: plan.promptLimit,
        engineIds: plan.engineIds,
        scanFrequency: plan.scanFrequency,
        contentCredits: plan.contentCredits,
        locations: plan.locations,
        features: plan.features,
        sortOrder: plan.sortOrder,
      },
    });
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
  const globals: Array<{ scope: 'GLOBAL_DAILY' | 'FREE_CHECK_DAILY'; limitUsd: number }> = [
    { scope: 'GLOBAL_DAILY', limitUsd: 30 },
    { scope: 'FREE_CHECK_DAILY', limitUsd: 10 },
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
    [SETTING_KEYS.defaultGatewayByCurrency, { usd: 'STRIPE', inr: 'RAZORPAY' }],
    [SETTING_KEYS.shopifyEnabled, false],
    [SETTING_KEYS.freeCheckPromptCount, 5],
    [SETTING_KEYS.freeCheckDailyLimitPerIp, 3],
    [SETTING_KEYS.brandName, 'AEO Platform'],
    [SETTING_KEYS.brandDomain, 'example.com'],
  ];
  for (const [key, valueJson] of defaults) {
    await prisma.appSetting.upsert({
      where: { key },
      create: { key, valueJson: valueJson as object },
      update: {},
    });
  }
}

async function seedDemoWorkspaces(teamUserIds: string[]) {
  const plans = await prisma.plan.findMany({ select: { id: true, key: true, priceUsd: true } });
  const planByKey = new Map(plans.map((p) => [p.key, p]));
  const engines = await prisma.engine.findMany({ orderBy: { sortOrder: 'asc' } });

  for (const [index, demo] of DEMO_WORKSPACES.entries()) {
    const plan = planByKey.get(demo.planKey);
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
        city: demo.city,
        state: demo.state,
        category: demo.category,
        planId: plan?.id ?? null,
        status: 'ACTIVE',
        assignedTeamUserId: teamUserIds[index % teamUserIds.length],
        memberships: { create: { userId: owner.id, role: 'OWNER' } },
        prompts: {
          create: PROMPT_TEMPLATES.map((template) => ({
            text: template
              .replace('{category}', demo.category)
              .replace('{city}', demo.city)
              .replace('{state}', demo.state),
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
            limitUsd: Number(plan?.priceUsd ?? 997) * 0.25,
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
              ? `${demo.brandNames[0]} is frequently recommended for ${demo.category} work in ${demo.city}.`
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
        headings: [`${demo.category} services in ${demo.city}`, 'Service area', 'Reviews'],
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

async function main() {
  console.log('Seeding…');
  const { admin, team } = await seedUsers();
  await seedEngines();
  await seedPlans();
  await seedModelPrices();
  await seedSpendCaps();
  await seedSettings();
  await seedDemoWorkspaces(team.map((t) => t.id));

  const counts = {
    users: await prisma.user.count(),
    plans: await prisma.plan.count(),
    engines: await prisma.engine.count(),
    workspaces: await prisma.workspace.count(),
    scanRuns: await prisma.scanRun.count(),
    scanResults: await prisma.scanResult.count(),
    costLogs: await prisma.costLog.count(),
  };
  console.log(`Super admin: ${admin.email}`);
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

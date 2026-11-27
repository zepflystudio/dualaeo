import { purgeExpiredCache } from '@/lib/ai/cache';
import { generateAssetsForScan } from '@/lib/assets/generate';
import { startOfUtcDay, evaluateSpendCaps } from '@/lib/cost/spend-caps';
import { prisma } from '@/lib/db';
import { runScan } from '@/lib/scan/run';
import { enqueue } from './boss';
import { QUEUES, type JobPayloads } from './queues';
import { text as textEntitlement } from '@/lib/entitlements';

export type ProcessorMap = {
  [Q in keyof JobPayloads]: (data: JobPayloads[Q], jobId: string) => Promise<unknown>;
};

/**
 * Every processor is idempotent: re-running it with the same payload converges
 * on the same state rather than duplicating work.
 */
export const processors: ProcessorMap = {
  [QUEUES.indexNowPing]: async ({ urls }) => {
    const { pingIndexNow } = await import('@/lib/seo/indexnow');
    return pingIndexNow(urls);
  },

  [QUEUES.seedScan]: async ({ industryId, marketCode, city }, jobId) => {
    const { runSeedScan } = await import('@/lib/seo/seed-scan');
    return runSeedScan({ industryId, marketCode, city, jobId });
  },

  [QUEUES.seoDataGate]: async () => {
    const { runDataGate } = await import('@/lib/seo/data-gate');
    return runDataGate();
  },

  [QUEUES.contentPublish]: async () => {
    const { publishScheduledPages } = await import('@/lib/content/publish');
    return publishScheduledPages();
  },

  [QUEUES.freeCheckWaitlist]: async () => {
    const { releaseWaitlist } = await import('@/lib/free-check/start');
    return releaseWaitlist();
  },

  [QUEUES.freeCheck]: async ({ leadId, notify }, jobId) => {
    const existing = await prisma.scanRun.findFirst({
      where: { leadId, kind: 'FREE', status: { in: ['COMPLETED', 'PARTIAL'] } },
    });
    if (existing) return { scanRunId: existing.id, skipped: true };

    const queued = await prisma.scanRun.findFirst({
      where: { leadId, kind: 'FREE', status: { in: ['QUEUED', 'RUNNING', 'FAILED'] } },
      orderBy: { createdAt: 'desc' },
    });

    const result = await runScan({
      target: { kind: 'FREE', leadId },
      jobId,
      scanRunId: queued?.id,
    });
    const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { utm: true } });
    const { storedAnalytics } = await import('@/lib/analytics/attribution');
    const { trackEvent } = await import('@/lib/analytics/events');
    await trackEvent('free_check_complete', { score: result.score }, storedAnalytics(lead?.utm));
    // Waitlisted visitors left the site long ago: their report goes out by email.
    if (notify) {
      const { sendFreeCheckReportEmail } = await import('@/lib/free-check/report');
      await sendFreeCheckReportEmail(leadId);
    }
    return result;
  },

  [QUEUES.fullAudit]: async ({ workspaceId }, jobId) => {
    const result = await runScan({ target: { kind: 'AUDIT', workspaceId }, jobId });
    await enqueue(QUEUES.generateAssets, { scanRunId: result.scanRunId }, {
      singletonKey: `assets:${result.scanRunId}`,
    });
    return result;
  },

  [QUEUES.weeklyScan]: async ({ workspaceId }, jobId) => {
    const result = await runScan({ target: { kind: 'WEEKLY', workspaceId }, jobId });
    await enqueue(QUEUES.generateAssets, { scanRunId: result.scanRunId }, {
      singletonKey: `assets:${result.scanRunId}`,
    });
    await enqueue(
      QUEUES.mondayBrief,
      { workspaceId, scanRunId: result.scanRunId },
      { singletonKey: `brief:${result.scanRunId}` },
    );
    return result;
  },

  /** Fans weekly scans out, staggered so we never hit a provider all at once. */
  [QUEUES.weeklyScanDispatch]: async () => {
    const candidates = await prisma.workspace.findMany({
      where: { status: { in: ['ACTIVE', 'TRIAL'] } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    // Frequency is a plan feature (snapshot or override), not a column.
    const workspaces: { id: string }[] = [];
    for (const candidate of candidates) {
      if ((await textEntitlement(candidate.id, 'scan_frequency'))?.toLowerCase() === 'weekly') {
        workspaces.push(candidate);
      }
    }

    for (const [index, workspace] of workspaces.entries()) {
      await enqueue(
        QUEUES.weeklyScan,
        { workspaceId: workspace.id },
        {
          singletonKey: `weekly:${workspace.id}:${new Date().toISOString().slice(0, 10)}`,
          startAfter: index * 90,
        },
      );
    }
    return { dispatched: workspaces.length };
  },

  [QUEUES.generateAssets]: async ({ scanRunId }, jobId) => {
    return generateAssetsForScan({ scanRunId, jobId });
  },

  /** Quality gate → automatic approval → publish, for one draft (spec 20). */
  [QUEUES.autopilotAsset]: async ({ assetId }, jobId) => {
    const { runAutopilotForAsset } = await import('@/lib/autopilot/run');
    const outcome = await runAutopilotForAsset(assetId, jobId);
    return outcome.status === 'skipped' ? outcome : { status: outcome.status, issues: outcome.gate.issues.length };
  },

  [QUEUES.brandFacts]: async ({ workspaceId }, jobId) => {
    const { refreshBrandFacts } = await import('@/lib/autopilot/facts');
    const facts = await refreshBrandFacts(workspaceId, jobId);
    return { source: facts.source, services: facts.services.length };
  },

  /** Publishes via the workspace's connected integration (WordPress or GBP). */
  [QUEUES.publishAsset]: async ({ assetId }) => {
    const asset = await prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) return { skipped: 'asset gone' };
    if (asset.status !== 'CLIENT_APPROVED') return { skipped: asset.status };
    const { publishAsset } = await import('@/lib/assets/publish');
    const result = await publishAsset(assetId);
    if (result.status === 'PUBLISHED' && asset.type === 'BLOG_POST') {
      const { markPlanItemPublished } = await import('@/lib/autopilot/content');
      await markPlanItemPublished(assetId);
      // New articles get linked from related pages once they are live.
      await enqueue(QUEUES.internalLinks, { assetId }, { singletonKey: `links:${assetId}`, startAfter: 600 });
    }
    return result;
  },

  [QUEUES.mondayBrief]: async ({ workspaceId, scanRunId }) => {
    const { sendMondayBrief } = await import('@/lib/reports/monday-brief');
    return sendMondayBrief({ workspaceId, scanRunId });
  },

  [QUEUES.monthlyReport]: async ({ workspaceId }) => {
    const { sendMonthlyReports } = await import('@/lib/reports/monthly');
    return sendMonthlyReports(workspaceId ? { workspaceId } : {});
  },

  [QUEUES.integrationHealth]: async () => {
    const { runIntegrationHealthCheck } = await import('@/lib/integrations/health');
    return runIntegrationHealthCheck();
  },

  /** Hourly: refresh the admin cost rollups and re-check the caps. */
  [QUEUES.costRollup]: async () => {
    const since = startOfUtcDay();
    const [today, byProvider] = await Promise.all([
      prisma.costLog.aggregate({ _sum: { costUsd: true }, where: { createdAt: { gte: since } } }),
      prisma.costLog.groupBy({
        by: ['provider'],
        _sum: { costUsd: true },
        where: { createdAt: { gte: since } },
      }),
    ]);

    const violations = await evaluateSpendCaps({ workspaceId: null, kind: 'SCAN' });
    await prisma.appSetting.upsert({
      where: { key: 'cost.rollup.today' },
      create: {
        key: 'cost.rollup.today',
        valueJson: rollupPayload(today._sum.costUsd, byProvider, violations.length),
      },
      update: { valueJson: rollupPayload(today._sum.costUsd, byProvider, violations.length) },
    });
    return { totalUsd: Number(today._sum.costUsd ?? 0), violations: violations.length };
  },

  [QUEUES.dunning]: async ({ subscriptionId, step }) => {
    const { runDunningStep } = await import('@/lib/payments/dunning');
    return runDunningStep({ subscriptionId, step });
  },

  [QUEUES.deliveryCheck]: async () => {
    const { runDeliveryCheck } = await import('@/lib/delivery/check');
    return runDeliveryCheck();
  },

  [QUEUES.subscriptionExpiry]: async () => {
    const { expireSubscriptions } = await import('@/lib/payments/lifecycle');
    return expireSubscriptions();
  },

  [QUEUES.paymentLinks]: async () => {
    const { sendRenewalLinks } = await import('@/lib/payments/lifecycle');
    return sendRenewalLinks();
  },

  [QUEUES.abandonedCheckout]: async () => {
    const { remindAbandonedCheckouts } = await import('@/lib/payments/lifecycle');
    return remindAbandonedCheckouts();
  },

  [QUEUES.cachePurge]: async () => {
    const { purgeExpiredRateLimits } = await import('@/lib/rate-limit');
    return {
      cacheRows: await purgeExpiredCache(),
      rateLimitRows: await purgeExpiredRateLimits(),
    };
  },

  // ─────────────────────────── growth (P15) ───────────────────────────

  [QUEUES.seoAudit]: async () => {
    const { runSeoAudit } = await import('@/lib/seo/audit');
    return runSeoAudit();
  },

  [QUEUES.pageSpeed]: async () => {
    const { runPageSpeed } = await import('@/lib/seo/audit');
    return runPageSpeed();
  },

  [QUEUES.gscSync]: async () => {
    const { syncGsc } = await import('@/lib/seo/gsc');
    return syncGsc();
  },

  [QUEUES.seoOpportunities]: async () => {
    const { queueOpportunities } = await import('@/lib/seo/opportunities');
    return queueOpportunities();
  },

  [QUEUES.seoBrief]: async ({ itemId, userId, draft }) => {
    const { generateBrief, draftWithAi } = await import('@/lib/seo/brief');
    const brief = await generateBrief(itemId, userId ?? null);
    if (!draft) return { briefed: true, costUsd: brief.costUsd };
    const result = await draftWithAi(itemId, userId ?? null);
    return {
      briefed: true,
      drafted: true,
      pageId: result.pageId,
      lintScore: result.lint.score,
      costUsd: brief.costUsd + result.costUsd,
    };
  },

  [QUEUES.backlinkVerify]: async () => {
    const { verifyBacklinks } = await import('@/lib/marketing/backlinks');
    return verifyBacklinks();
  },

  [QUEUES.leadNurture]: async () => {
    const { runNurture } = await import('@/lib/leads/nurture');
    return runNurture();
  },

  [QUEUES.dailyDigest]: async () => {
    const { sendDailyDigest } = await import('@/lib/growth/digest');
    return sendDailyDigest();
  },

  // ───────────────────────────── autopilot (spec 20) ─────────────────────────────
  [QUEUES.autopilotDaily]: async () => (await import('@/lib/autopilot/dispatch')).dispatchDaily(),
  [QUEUES.autopilotWeekly]: async () => (await import('@/lib/autopilot/dispatch')).dispatchWeekly(),
  [QUEUES.autopilotDigest]: async () => (await import('@/lib/autopilot/digest')).sendAutopilotDigests(),
  [QUEUES.contentPlan]: async ({ workspaceId }, jobId) => (await import('@/lib/autopilot/content')).planContent(workspaceId, jobId),
  [QUEUES.contentDispatch]: async () => (await import('@/lib/autopilot/content')).dispatchDueContent(),
  [QUEUES.contentWrite]: async ({ itemId }, jobId) => (await import('@/lib/autopilot/content')).writeContentItem(itemId, jobId),
  [QUEUES.contentRefresh]: async ({ workspaceId }, jobId) => (await import('@/lib/autopilot/content')).refreshStaleContent(workspaceId, jobId),
  [QUEUES.siteCrawl]: async ({ workspaceId }) => {
    const result = await (await import('@/lib/autopilot/technical')).crawlSite(workspaceId);
    await enqueue(QUEUES.techFix, { workspaceId }, { singletonKey: `tech-fix:${workspaceId}:${new Date().toISOString().slice(0, 10)}` });
    return result;
  },
  [QUEUES.techFix]: async ({ workspaceId }, jobId) => (await import('@/lib/autopilot/technical')).planTechnicalFixes(workspaceId, jobId),
  [QUEUES.internalLinks]: async ({ assetId }) => (await import('@/lib/autopilot/technical')).linkNewPost(assetId),
  [QUEUES.prospectDiscover]: async ({ workspaceId }, jobId) => {
    const result = await (await import('@/lib/outreach/prospects')).discoverProspects(workspaceId, jobId);
    await enqueue(QUEUES.outreachQueue, { workspaceId }, { singletonKey: `outreach-queue:${workspaceId}:${new Date().toISOString().slice(0, 10)}` });
    return result;
  },
  [QUEUES.outreachQueue]: async ({ workspaceId }, jobId) => (await import('@/lib/outreach/sequence')).queueSequences(workspaceId, jobId),
  [QUEUES.outreachSend]: async () => (await import('@/lib/outreach/sequence')).sendDueOutreach(),
  [QUEUES.outreachReplies]: async () => (await import('@/lib/outreach/sequence')).checkOutreachReplies(),
  [QUEUES.outreachVerify]: async () => (await import('@/lib/outreach/sequence')).verifyProspectLinks(),
  [QUEUES.reviewReplies]: async ({ workspaceId }, jobId) => (await import('@/lib/autopilot/reviews')).replyToNewReviews(workspaceId, jobId),
};

function rollupPayload(
  total: unknown,
  byProvider: { provider: string; _sum: { costUsd: unknown } }[],
  violations: number,
) {
  return {
    generatedAt: new Date().toISOString(),
    totalUsd: Number(total ?? 0),
    byProvider: byProvider.map((row) => ({
      provider: row.provider,
      costUsd: Number(row._sum.costUsd ?? 0),
    })),
    capViolations: violations,
  };
}

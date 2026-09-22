/** Every queue name and its payload shape, in one place. */
export const QUEUES = {
  freeCheck: 'free-check',
  fullAudit: 'full-audit',
  weeklyScan: 'weekly-scan',
  weeklyScanDispatch: 'weekly-scan-dispatch',
  generateAssets: 'generate-assets',
  publishAsset: 'publish-asset',
  mondayBrief: 'monday-brief',
  monthlyReport: 'monthly-report',
  integrationHealth: 'integration-health',
  costRollup: 'cost-rollup',
  dunning: 'dunning',
  cachePurge: 'cache-purge',
  deliveryCheck: 'delivery-check',
  subscriptionExpiry: 'subscription-expiry',
  paymentLinks: 'payment-links',
  abandonedCheckout: 'abandoned-checkout',
  freeCheckWaitlist: 'free-check-waitlist',
  indexNowPing: 'indexnow-ping',
  seedScan: 'seed-scan',
  seoDataGate: 'seo-data-gate',
  contentPublish: 'content-publish',
  seoAudit: 'seo-audit',
  seoOpportunities: 'seo-opportunities',
  seoBrief: 'seo-brief',
  gscSync: 'gsc-sync',
  pageSpeed: 'pagespeed',
  backlinkVerify: 'backlink-verify',
  leadNurture: 'lead-nurture',
  dailyDigest: 'daily-digest',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export type JobPayloads = {
  'free-check': { leadId: string; notify?: boolean; promptLimit?: number };
  'full-audit': { workspaceId: string; paymentId?: string };
  'weekly-scan': { workspaceId: string };
  'weekly-scan-dispatch': Record<string, never>;
  'generate-assets': { scanRunId: string };
  'publish-asset': { assetId: string };
  'monday-brief': { workspaceId: string; scanRunId: string };
  'monthly-report': { workspaceId?: string };
  'integration-health': Record<string, never>;
  'cost-rollup': Record<string, never>;
  dunning: { subscriptionId: string; step: 0 | 3 | 7 };
  'cache-purge': Record<string, never>;
  'delivery-check': Record<string, never>;
  'subscription-expiry': Record<string, never>;
  'payment-links': Record<string, never>;
  'abandoned-checkout': Record<string, never>;
  'free-check-waitlist': Record<string, never>;
  'indexnow-ping': { urls: string[] };
  'seed-scan': { industryId: string; marketCode: string; city: string | null };
  'seo-data-gate': Record<string, never>;
  'content-publish': Record<string, never>;
  'seo-audit': Record<string, never>;
  'seo-opportunities': Record<string, never>;
  'seo-brief': { itemId: string; userId?: string | null; draft?: boolean };
  'gsc-sync': Record<string, never>;
  pagespeed: Record<string, never>;
  'backlink-verify': Record<string, never>;
  'lead-nurture': Record<string, never>;
  'daily-digest': Record<string, never>;
};

/** Cron schedules, all UTC. Weekly scans fan out from a single dispatcher. */
export const SCHEDULES: { queue: QueueName; cron: string }[] = [
  { queue: QUEUES.weeklyScanDispatch, cron: '0 6 * * 1' },
  { queue: QUEUES.integrationHealth, cron: '15 7 * * *' },
  { queue: QUEUES.costRollup, cron: '5 * * * *' },
  { queue: QUEUES.monthlyReport, cron: '0 8 1 * *' },
  { queue: QUEUES.cachePurge, cron: '30 3 * * *' },
  { queue: QUEUES.deliveryCheck, cron: '0 5 * * *' },
  { queue: QUEUES.subscriptionExpiry, cron: '20 * * * *' },
  { queue: QUEUES.paymentLinks, cron: '0 9 * * *' },
  { queue: QUEUES.abandonedCheckout, cron: '40 * * * *' },
  { queue: QUEUES.freeCheckWaitlist, cron: '10 0 * * *' },
  { queue: QUEUES.seoDataGate, cron: '30 4 * * *' },
  // Scheduled CMS pages go live on the hour they are due.
  { queue: QUEUES.contentPublish, cron: '2 * * * *' },
  { queue: QUEUES.seoAudit, cron: '45 2 * * *' },
  { queue: QUEUES.gscSync, cron: '10 6 * * *' },
  { queue: QUEUES.seoOpportunities, cron: '0 7 * * 1' },
  { queue: QUEUES.pageSpeed, cron: '30 3 * * 1' },
  { queue: QUEUES.backlinkVerify, cron: '0 4 * * 2' },
  { queue: QUEUES.leadNurture, cron: '0 10 * * *' },
  // Hourly; the processor sends only at 08:00 in the site timezone.
  { queue: QUEUES.dailyDigest, cron: '0 * * * *' },

];

export const QUEUE_OPTIONS: Partial<
  Record<QueueName, { retryLimit: number; retryDelay: number; retryBackoff: boolean; expireInSeconds: number }>
> = {
  'free-check': { retryLimit: 2, retryDelay: 20, retryBackoff: true, expireInSeconds: 600 },
  'full-audit': { retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 3600 },
  'weekly-scan': { retryLimit: 2, retryDelay: 120, retryBackoff: true, expireInSeconds: 3600 },
  'generate-assets': { retryLimit: 2, retryDelay: 60, retryBackoff: true, expireInSeconds: 900 },
  'publish-asset': { retryLimit: 3, retryDelay: 60, retryBackoff: true, expireInSeconds: 600 },
};

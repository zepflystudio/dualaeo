-- CreateEnum
CREATE TYPE "PlanKind" AS ENUM ('FREE', 'ONE_TIME', 'RECURRING');

-- CreateEnum
CREATE TYPE "PlanGroup" AS ENUM ('FREE', 'DIY', 'DONE_FOR_YOU', 'AUDIT');

-- CreateEnum
CREATE TYPE "BillingInterval" AS ENUM ('MONTH', 'YEAR', 'ONCE');

-- CreateEnum
CREATE TYPE "BillingMode" AS ENUM ('SUBSCRIPTION', 'PAYMENT_LINK');

-- CreateEnum
CREATE TYPE "FeatureKind" AS ENUM ('BOOLEAN', 'LIMIT', 'TEXT');

-- CreateEnum
CREATE TYPE "MarketPhase" AS ENUM ('PHASE_1', 'PHASE_2', 'OFF');

-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'MOCK';

-- AlterTable (additive first; legacy columns are dropped after the backfill below)
ALTER TABLE "Lead" ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'US',
ADD COLUMN     "industryId" TEXT,
ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN     "region" TEXT,
ALTER COLUMN "city" DROP NOT NULL,
ALTER COLUMN "city" DROP DEFAULT;

-- AlterTable
ALTER TABLE "Plan" ADD COLUMN     "annualEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "badge" TEXT,
ADD COLUMN     "bookCall" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ctaLabel" TEXT NOT NULL DEFAULT 'Start now',
ADD COLUMN     "group" "PlanGroup" NOT NULL DEFAULT 'DIY',
ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "kind" "PlanKind" NOT NULL DEFAULT 'RECURRING',
ADD COLUMN     "selfServe" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "tagline" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "trialDays" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "entitlementSnapshot" JSONB,
ADD COLUMN     "interval" "BillingInterval" NOT NULL DEFAULT 'MONTH',
ADD COLUMN     "utm" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'US',
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'USD',
ADD COLUMN     "industryId" TEXT,
ADD COLUMN     "isLocalBusiness" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'en',
ADD COLUMN     "region" TEXT,
ALTER COLUMN "city" DROP NOT NULL;

-- CreateTable
CREATE TABLE "PlanPrice" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "interval" "BillingInterval" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "billingMode" "BillingMode" NOT NULL DEFAULT 'SUBSCRIPTION',
    "razorpayPlanId" TEXT,
    "stripePriceId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanPrice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feature" (
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "kind" "FeatureKind" NOT NULL DEFAULT 'BOOLEAN',
    "unit" TEXT,
    "group" TEXT NOT NULL DEFAULT 'Tracking',
    "showOnPricing" BOOLEAN NOT NULL DEFAULT true,
    "metered" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deliveryMetric" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Feature_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "PlanFeature" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "featureKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "limitValue" INTEGER,
    "textValue" TEXT,
    "highlight" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PlanFeature_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkspaceOverride" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "featureKey" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "limitValue" INTEGER,
    "textValue" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkspaceOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsageCounter" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "featureKey" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsageCounter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Market" (
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "phase" "MarketPhase" NOT NULL DEFAULT 'OFF',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Market_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "MarketCity" (
    "id" TEXT NOT NULL,
    "marketCode" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "region" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketCity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Industry" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "schemaTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "promptTemplates" JSONB NOT NULL DEFAULT '[]',
    "isLocal" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Industry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "brandName" TEXT NOT NULL DEFAULT 'RankInAISEO',
    "logoUrl" TEXT,
    "primaryDomain" TEXT NOT NULL DEFAULT 'rankinaiseo.com',
    "legalEntity" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "taxId" TEXT NOT NULL DEFAULT '',
    "invoiceNote" TEXT NOT NULL DEFAULT '',
    "supportEmail" TEXT NOT NULL DEFAULT 'support@rankinaiseo.com',
    "bookingUrl" TEXT NOT NULL DEFAULT '',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "launchDate" TIMESTAMP(3),
    "defaultAuthorId" TEXT,
    "flags" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanPrice_currency_active_idx" ON "PlanPrice"("currency", "active");

-- CreateIndex
CREATE UNIQUE INDEX "PlanPrice_planId_currency_interval_key" ON "PlanPrice"("planId", "currency", "interval");

-- CreateIndex
CREATE INDEX "Feature_group_sortOrder_idx" ON "Feature"("group", "sortOrder");

-- CreateIndex
CREATE INDEX "PlanFeature_featureKey_idx" ON "PlanFeature"("featureKey");

-- CreateIndex
CREATE UNIQUE INDEX "PlanFeature_planId_featureKey_key" ON "PlanFeature"("planId", "featureKey");

-- CreateIndex
CREATE INDEX "WorkspaceOverride_featureKey_idx" ON "WorkspaceOverride"("featureKey");

-- CreateIndex
CREATE UNIQUE INDEX "WorkspaceOverride_workspaceId_featureKey_key" ON "WorkspaceOverride"("workspaceId", "featureKey");

-- CreateIndex
CREATE INDEX "UsageCounter_workspaceId_createdAt_idx" ON "UsageCounter"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "UsageCounter_workspaceId_featureKey_period_key" ON "UsageCounter"("workspaceId", "featureKey", "period");

-- CreateIndex
CREATE UNIQUE INDEX "Market_slug_key" ON "Market"("slug");

-- CreateIndex
CREATE INDEX "Market_enabled_sortOrder_idx" ON "Market"("enabled", "sortOrder");

-- CreateIndex
CREATE INDEX "MarketCity_marketCode_priority_idx" ON "MarketCity"("marketCode", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "MarketCity_marketCode_slug_key" ON "MarketCity"("marketCode", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Industry_slug_key" ON "Industry"("slug");

-- CreateIndex
CREATE INDEX "Industry_parentId_idx" ON "Industry"("parentId");

-- CreateIndex
CREATE INDEX "Industry_active_sortOrder_idx" ON "Industry"("active", "sortOrder");

-- CreateIndex
CREATE INDEX "Lead_industryId_idx" ON "Lead"("industryId");

-- CreateIndex
CREATE INDEX "Workspace_industryId_idx" ON "Workspace"("industryId");

-- AddForeignKey
ALTER TABLE "Workspace" ADD CONSTRAINT "Workspace_industryId_fkey" FOREIGN KEY ("industryId") REFERENCES "Industry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanPrice" ADD CONSTRAINT "PlanPrice_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanFeature" ADD CONSTRAINT "PlanFeature_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanFeature" ADD CONSTRAINT "PlanFeature_featureKey_fkey" FOREIGN KEY ("featureKey") REFERENCES "Feature"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceOverride" ADD CONSTRAINT "WorkspaceOverride_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkspaceOverride" ADD CONSTRAINT "WorkspaceOverride_featureKey_fkey" FOREIGN KEY ("featureKey") REFERENCES "Feature"("key") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsageCounter" ADD CONSTRAINT "UsageCounter_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketCity" ADD CONSTRAINT "MarketCity_marketCode_fkey" FOREIGN KEY ("marketCode") REFERENCES "Market"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Industry" ADD CONSTRAINT "Industry_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Industry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_industryId_fkey" FOREIGN KEY ("industryId") REFERENCES "Industry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Backfill: nothing already stored is thrown away ────────────────────────

-- Legacy free-text categories become Industry rows (the seed later fills in names and templates).
INSERT INTO "Industry" ("id", "slug", "name", "isLocal", "updatedAt")
SELECT DISTINCT 'legacy_' || lower(c), lower(c), initcap(c), true, CURRENT_TIMESTAMP
FROM (
  SELECT "category" AS c FROM "Workspace" WHERE "category" <> ''
  UNION SELECT "category" FROM "Lead" WHERE "category" <> ''
) AS legacy
ON CONFLICT ("slug") DO NOTHING;

UPDATE "Workspace" SET
  "region" = NULLIF("state", ''),
  "city" = NULLIF("city", ''),
  "isLocalBusiness" = COALESCE("city", '') <> '';
UPDATE "Workspace" AS w SET "industryId" = i."id"
FROM "Industry" AS i WHERE i."slug" = lower(w."category");

UPDATE "Lead" SET "region" = NULLIF("state", ''), "city" = NULLIF("city", '');
UPDATE "Lead" AS l SET "industryId" = i."id"
FROM "Industry" AS i WHERE i."slug" = lower(l."category");

-- Plan type from the old interval + price.
UPDATE "Plan" SET
  "kind" = (CASE WHEN "priceUsd" = 0 THEN 'FREE' WHEN "interval" = 'ONE_TIME' THEN 'ONE_TIME' ELSE 'RECURRING' END)::"PlanKind",
  "group" = (CASE WHEN "priceUsd" = 0 THEN 'FREE' WHEN "interval" = 'ONE_TIME' THEN 'AUDIT' ELSE 'DONE_FOR_YOU' END)::"PlanGroup",
  "isPublic" = "priceUsd" > 0;

-- USD prices move to PlanPrice. INR prices are dropped: India is not a launch market.
INSERT INTO "PlanPrice" ("id", "planId", "currency", "interval", "amount", "stripePriceId", "updatedAt")
SELECT 'legacy_usd_' || "id", "id", 'USD',
  (CASE "interval" WHEN 'ONE_TIME' THEN 'ONCE' WHEN 'YEARLY' THEN 'YEAR' ELSE 'MONTH' END)::"BillingInterval",
  "priceUsd", "stripePriceId", CURRENT_TIMESTAMP
FROM "Plan" WHERE "priceUsd" > 0;

-- Limit columns become PlanFeature rows.
INSERT INTO "Feature" ("key", "name", "kind", "unit", "group", "metered", "sortOrder", "updatedAt") VALUES
  ('tracked_prompts', 'Tracked buyer questions', 'LIMIT', 'prompts', 'Tracking', false, 10, CURRENT_TIMESTAMP),
  ('engines', 'AI engines', 'LIMIT', 'engines', 'Tracking', false, 20, CURRENT_TIMESTAMP),
  ('scan_frequency', 'Scan frequency', 'TEXT', NULL, 'Tracking', false, 30, CURRENT_TIMESTAMP),
  ('locations', 'Locations', 'LIMIT', 'locations', 'Tracking', false, 60, CURRENT_TIMESTAMP),
  ('content_pieces', 'Content pieces', 'LIMIT', 'per month', 'Done-for-you', true, 130, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "PlanFeature" ("id", "planId", "featureKey", "enabled", "limitValue", "textValue")
SELECT 'legacy_tp_' || "id", "id", 'tracked_prompts', true, "promptLimit", NULL FROM "Plan"
UNION ALL
SELECT 'legacy_en_' || "id", "id", 'engines', true, GREATEST(cardinality("engineIds"), 1), NULL FROM "Plan"
UNION ALL
SELECT 'legacy_sf_' || "id", "id", 'scan_frequency', true, NULL,
  CASE "scanFrequency" WHEN 'WEEKLY' THEN 'Weekly' WHEN 'MONTHLY' THEN 'Monthly' ELSE 'One-time' END FROM "Plan"
UNION ALL
SELECT 'legacy_lo_' || "id", "id", 'locations', true, "locations", NULL FROM "Plan"
UNION ALL
SELECT 'legacy_cp_' || "id", "id", 'content_pieces', "contentCredits" > 0, "contentCredits", NULL FROM "Plan";

-- ─── Drop what the backfill replaced ────────────────────────────────────────

ALTER TABLE "Lead" DROP COLUMN "category",
DROP COLUMN "state";

ALTER TABLE "Plan" DROP COLUMN "contentCredits",
DROP COLUMN "engineIds",
DROP COLUMN "features",
DROP COLUMN "interval",
DROP COLUMN "locations",
DROP COLUMN "priceInr",
DROP COLUMN "priceUsd",
DROP COLUMN "promptLimit",
DROP COLUMN "razorpayPlanId",
DROP COLUMN "scanFrequency",
DROP COLUMN "stripePriceId";

ALTER TABLE "Workspace" DROP COLUMN "category",
DROP COLUMN "state";

-- DropEnum
DROP TYPE "PlanInterval";

-- DropEnum
DROP TYPE "ScanFrequency";

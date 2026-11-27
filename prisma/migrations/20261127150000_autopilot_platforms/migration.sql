-- Autopilot platforms, content plan, technical SEO inventory, off-page outreach (spec 20, A2-A7).
ALTER TYPE "IntegrationKind" ADD VALUE 'WEBFLOW';
ALTER TYPE "IntegrationKind" ADD VALUE 'WIX';
ALTER TYPE "IntegrationKind" ADD VALUE 'SNIPPET';
ALTER TYPE "IntegrationKind" ADD VALUE 'GMAIL';
ALTER TYPE "IntegrationKind" ADD VALUE 'OUTLOOK';

ALTER TYPE "AssetType" ADD VALUE 'BLOG_POST';
ALTER TYPE "AssetType" ADD VALUE 'PAGE_META';
ALTER TYPE "AssetType" ADD VALUE 'ALT_TEXT';
ALTER TYPE "AssetType" ADD VALUE 'REDIRECT';
ALTER TYPE "AssetType" ADD VALUE 'INTERNAL_LINKS';
ALTER TYPE "AssetType" ADD VALUE 'ROBOTS';
ALTER TYPE "AssetType" ADD VALUE 'REVIEW_REPLY';

CREATE TYPE "ContentPlanStatus" AS ENUM ('PLANNED', 'WRITING', 'PUBLISHED', 'SKIPPED');
CREATE TYPE "ProspectKind" AS ENUM ('UNLINKED_MENTION', 'BACKLINK_GAP', 'BROKEN_LINK', 'RESOURCE_PAGE');
CREATE TYPE "LinkProspectStatus" AS ENUM ('NEW', 'QUEUED', 'CONTACTED', 'REPLIED', 'WON', 'LOST', 'SKIPPED', 'UNSUBSCRIBED');
CREATE TYPE "OutreachStatus" AS ENUM ('SCHEDULED', 'SENT', 'REPLIED', 'BOUNCED', 'CANCELLED', 'FAILED');

ALTER TABLE "Workspace"
  ADD COLUMN "autopilotSettings" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "publicKey" TEXT,
  ADD COLUMN "platform" TEXT;
CREATE UNIQUE INDEX "Workspace_publicKey_key" ON "Workspace"("publicKey");

ALTER TABLE "Asset"
  ADD COLUMN "meta" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "scheduledFor" TIMESTAMP(3);

CREATE TABLE "SitePage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "title" TEXT,
    "metaDescription" TEXT,
    "h1" TEXT,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "statusCode" INTEGER,
    "platformRef" TEXT,
    "pageType" TEXT,
    "issues" JSONB NOT NULL DEFAULT '[]',
    "imagesMissingAlt" JSONB NOT NULL DEFAULT '[]',
    "clicks28d" INTEGER NOT NULL DEFAULT 0,
    "impressions28d" INTEGER NOT NULL DEFAULT 0,
    "lastModifiedAt" TIMESTAMP(3),
    "lastCrawledAt" TIMESTAMP(3),
    "lastFixedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SitePage_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SitePage_workspaceId_url_key" ON "SitePage"("workspaceId", "url");
CREATE INDEX "SitePage_workspaceId_lastCrawledAt_idx" ON "SitePage"("workspaceId", "lastCrawledAt");
ALTER TABLE "SitePage" ADD CONSTRAINT "SitePage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ContentPlanItem" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "question" TEXT,
    "intent" TEXT NOT NULL DEFAULT 'informational',
    "cluster" TEXT,
    "source" TEXT NOT NULL DEFAULT 'ai',
    "priority" INTEGER NOT NULL DEFAULT 50,
    "searchVolume" INTEGER,
    "status" "ContentPlanStatus" NOT NULL DEFAULT 'PLANNED',
    "scheduledFor" TIMESTAMP(3),
    "assetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContentPlanItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ContentPlanItem_workspaceId_keyword_key" ON "ContentPlanItem"("workspaceId", "keyword");
CREATE INDEX "ContentPlanItem_workspaceId_status_scheduledFor_idx" ON "ContentPlanItem"("workspaceId", "status", "scheduledFor");
ALTER TABLE "ContentPlanItem" ADD CONSTRAINT "ContentPlanItem_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "LinkProspect" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "kind" "ProspectKind" NOT NULL,
    "url" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "pageTitle" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "contactEmail" TEXT,
    "contactName" TEXT,
    "targetUrl" TEXT,
    "score" INTEGER NOT NULL DEFAULT 0,
    "status" "LinkProspectStatus" NOT NULL DEFAULT 'NEW',
    "linkVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LinkProspect_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LinkProspect_workspaceId_url_key" ON "LinkProspect"("workspaceId", "url");
CREATE INDEX "LinkProspect_workspaceId_status_idx" ON "LinkProspect"("workspaceId", "status");
ALTER TABLE "LinkProspect" ADD CONSTRAINT "LinkProspect_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OutreachMessage" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "prospectId" TEXT NOT NULL,
    "step" INTEGER NOT NULL DEFAULT 0,
    "toEmail" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "OutreachStatus" NOT NULL DEFAULT 'SCHEDULED',
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "providerMessageId" TEXT,
    "threadId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OutreachMessage_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OutreachMessage_workspaceId_status_scheduledFor_idx" ON "OutreachMessage"("workspaceId", "status", "scheduledFor");
CREATE INDEX "OutreachMessage_prospectId_step_idx" ON "OutreachMessage"("prospectId", "step");
ALTER TABLE "OutreachMessage" ADD CONSTRAINT "OutreachMessage_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OutreachMessage" ADD CONSTRAINT "OutreachMessage_prospectId_fkey" FOREIGN KEY ("prospectId") REFERENCES "LinkProspect"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "OutreachSuppression" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT 'unsubscribed',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OutreachSuppression_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OutreachSuppression_workspaceId_email_key" ON "OutreachSuppression"("workspaceId", "email");

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('HOME', 'CORE', 'SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT', 'HUB', 'LEGAL');

-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'NEEDS_REVIEW', 'SCHEDULED', 'PUBLISHED', 'NOINDEX_DATA_PENDING', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "KeywordStatus" AS ENUM ('NEW', 'TARGETED', 'RANKING', 'PARKED');

-- CreateEnum
CREATE TYPE "CalendarStatus" AS ENUM ('IDEA', 'BRIEFED', 'DRAFTING', 'REVIEW', 'SCHEDULED', 'PUBLISHED');

-- AlterEnum
ALTER TYPE "CostKind" ADD VALUE 'SEED';

-- AlterEnum
ALTER TYPE "ScanKind" ADD VALUE 'SEED';

-- AlterEnum
ALTER TYPE "SpendCapScope" ADD VALUE 'SEED_SCAN';

-- AlterTable
ALTER TABLE "ScanRun" ADD COLUMN     "city" TEXT,
ADD COLUMN     "industryId" TEXT,
ADD COLUMN     "marketCode" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "attribution" JSONB,
ADD COLUMN     "authorSlug" TEXT,
ADD COLUMN     "bio" TEXT,
ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "linkedinUrl" TEXT;

-- CreateTable
CREATE TABLE "ContentPage" (
    "id" TEXT NOT NULL,
    "type" "ContentType" NOT NULL,
    "slug" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "metaTitle" TEXT NOT NULL DEFAULT '',
    "metaDescription" TEXT NOT NULL DEFAULT '',
    "h1" TEXT NOT NULL DEFAULT '',
    "summary" TEXT NOT NULL DEFAULT '',
    "primaryKeyword" TEXT NOT NULL DEFAULT '',
    "secondaryKeywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "intent" TEXT NOT NULL DEFAULT '',
    "bodyMd" TEXT NOT NULL DEFAULT '',
    "faq" JSONB NOT NULL DEFAULT '[]',
    "schemaTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "industryId" TEXT,
    "marketCode" TEXT,
    "city" TEXT,
    "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT',
    "indexable" BOOLEAN NOT NULL DEFAULT true,
    "canonical" TEXT,
    "authorId" TEXT,
    "reviewedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "scheduledAt" TIMESTAMP(3),
    "lintScore" INTEGER,
    "lintReport" JSONB,
    "humanReviewed" BOOLEAN NOT NULL DEFAULT false,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "internalLinks" JSONB NOT NULL DEFAULT '[]',
    "ogImage" TEXT,
    "editedInAdmin" BOOLEAN NOT NULL DEFAULT false,
    "sourceHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentRevision" (
    "id" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "bodyMd" TEXT NOT NULL,
    "fields" JSONB NOT NULL DEFAULT '{}',
    "editorId" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Redirect" (
    "id" TEXT NOT NULL,
    "from" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "code" INTEGER NOT NULL DEFAULT 301,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "lastHitAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Redirect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Keyword" (
    "id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "cluster" TEXT NOT NULL DEFAULT '',
    "intent" TEXT NOT NULL DEFAULT '',
    "marketCode" TEXT NOT NULL DEFAULT 'US',
    "estVolume" TEXT NOT NULL DEFAULT '',
    "priority" TEXT NOT NULL DEFAULT 'Medium',
    "targetPath" TEXT,
    "targetPageId" TEXT,
    "status" "KeywordStatus" NOT NULL DEFAULT 'NEW',
    "gscPosition" DOUBLE PRECISION,
    "gscClicks" INTEGER,
    "gscImpressions" INTEGER,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Keyword_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentCalendarItem" (
    "id" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3),
    "dayOffset" INTEGER,
    "type" "ContentType" NOT NULL,
    "slug" TEXT NOT NULL DEFAULT '',
    "path" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "primaryKeyword" TEXT NOT NULL DEFAULT '',
    "angle" TEXT NOT NULL DEFAULT '',
    "briefMd" TEXT NOT NULL DEFAULT '',
    "status" "CalendarStatus" NOT NULL DEFAULT 'IDEA',
    "assigneeId" TEXT,
    "pageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentCalendarItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContentPage_path_key" ON "ContentPage"("path");

-- CreateIndex
CREATE INDEX "ContentPage_status_type_idx" ON "ContentPage"("status", "type");

-- CreateIndex
CREATE INDEX "ContentPage_industryId_idx" ON "ContentPage"("industryId");

-- CreateIndex
CREATE INDEX "ContentPage_marketCode_city_idx" ON "ContentPage"("marketCode", "city");

-- CreateIndex
CREATE INDEX "ContentPage_authorId_idx" ON "ContentPage"("authorId");

-- CreateIndex
CREATE UNIQUE INDEX "ContentPage_type_slug_key" ON "ContentPage"("type", "slug");

-- CreateIndex
CREATE INDEX "ContentRevision_pageId_createdAt_idx" ON "ContentRevision"("pageId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Redirect_from_key" ON "Redirect"("from");

-- CreateIndex
CREATE INDEX "Keyword_targetPageId_idx" ON "Keyword"("targetPageId");

-- CreateIndex
CREATE INDEX "Keyword_status_priority_idx" ON "Keyword"("status", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "Keyword_term_marketCode_key" ON "Keyword"("term", "marketCode");

-- CreateIndex
CREATE INDEX "ContentCalendarItem_status_dueDate_idx" ON "ContentCalendarItem"("status", "dueDate");

-- CreateIndex
CREATE INDEX "ContentCalendarItem_pageId_idx" ON "ContentCalendarItem"("pageId");

-- CreateIndex
CREATE INDEX "ScanRun_marketCode_city_createdAt_idx" ON "ScanRun"("marketCode", "city", "createdAt");

-- CreateIndex
CREATE INDEX "ScanRun_industryId_createdAt_idx" ON "ScanRun"("industryId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "User_authorSlug_key" ON "User"("authorSlug");

-- AddForeignKey
ALTER TABLE "ContentPage" ADD CONSTRAINT "ContentPage_industryId_fkey" FOREIGN KEY ("industryId") REFERENCES "Industry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPage" ADD CONSTRAINT "ContentPage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentPage" ADD CONSTRAINT "ContentPage_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "ContentPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_editorId_fkey" FOREIGN KEY ("editorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Keyword" ADD CONSTRAINT "Keyword_targetPageId_fkey" FOREIGN KEY ("targetPageId") REFERENCES "ContentPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentCalendarItem" ADD CONSTRAINT "ContentCalendarItem_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "ContentPage"("id") ON DELETE SET NULL ON UPDATE CASCADE;


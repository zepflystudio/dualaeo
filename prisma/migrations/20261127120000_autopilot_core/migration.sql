-- Autopilot core (spec 20, phase A1).
CREATE TYPE "AutopilotMode" AS ENUM ('AUTOPILOT', 'MANUAL');

ALTER TABLE "Workspace"
  ADD COLUMN "autopilotMode" "AutopilotMode" NOT NULL DEFAULT 'AUTOPILOT',
  ADD COLUMN "brandFacts" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "brandFactsAt" TIMESTAMP(3);

ALTER TABLE "Asset"
  ADD COLUMN "qualityReport" JSONB,
  ADD COLUMN "autopilotAttempts" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "AutopilotEvent" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "assetId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutopilotEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AutopilotEvent_workspaceId_createdAt_idx" ON "AutopilotEvent"("workspaceId", "createdAt");
CREATE INDEX "AutopilotEvent_kind_createdAt_idx" ON "AutopilotEvent"("kind", "createdAt");

ALTER TABLE "AutopilotEvent" ADD CONSTRAINT "AutopilotEvent_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterEnum
ALTER TYPE "CostKind" ADD VALUE 'TOOL';

-- AlterEnum
ALTER TYPE "SpendCapScope" ADD VALUE 'TOOLS_DAILY';

-- AlterTable
ALTER TABLE "ScanResult" ADD COLUMN     "unclear" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "ScanResult" ADD COLUMN     "cached" BOOLEAN NOT NULL DEFAULT false;


-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "renewalLinkFor" TIMESTAMP(3),
ADD COLUMN     "renewalLinkUrl" TEXT;


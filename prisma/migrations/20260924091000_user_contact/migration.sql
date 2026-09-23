-- Sign-up collects a phone and country so sales and billing have them.
ALTER TABLE "User" ADD COLUMN "phone" TEXT;
ALTER TABLE "User" ADD COLUMN "country" TEXT;

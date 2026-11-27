-- Rebrand: new column defaults for the site settings row.
ALTER TABLE "SiteSetting" ALTER COLUMN "brandName" SET DEFAULT 'BrandStudio360';
ALTER TABLE "SiteSetting" ALTER COLUMN "primaryDomain" SET DEFAULT 'brandstudio360.com';
ALTER TABLE "SiteSetting" ALTER COLUMN "supportEmail" SET DEFAULT 'support@brandstudio360.com';

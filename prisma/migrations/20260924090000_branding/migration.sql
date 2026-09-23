-- Branding assets (logo, hero and section visuals) editable in Super Admin.
ALTER TABLE "SiteSetting" ADD COLUMN "branding" JSONB NOT NULL DEFAULT '{}';

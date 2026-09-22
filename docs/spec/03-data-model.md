## 4. Data model (Prisma — implement fully, add indexes on every foreign key and on `workspaceId, createdAt`)

- `User` (id, email, name, role: SUPER_ADMIN | TEAM | CLIENT, createdAt, lastLoginAt)
- `Workspace` (id, parentId?, name, domain, brandNames[], industryId, country, region?, city?, language, currency, timezone, isLocalBusiness bool, planId, status, assignedTeamUserId?, createdAt)
- `Industry` (id, slug, name, parentId?, schemaTypes[], promptTemplates json, isLocal bool, active) — seed ~40: IT services, SaaS, hospital, clinic, doctor, dentist, law firm, accountant/CA, real estate, education/coaching, e-commerce, restaurant, hotel, travel agency, marketing agency, manufacturing, roofing, HVAC, plumbing, salon, gym, etc.
- `PlanPrice` (planId, currency, interval: MONTH | YEAR | ONCE, amount, billingMode: SUBSCRIPTION | PAYMENT_LINK, razorpayPlanId?, stripePriceId?, active)
- `Membership` (userId, workspaceId, role: OWNER | MEMBER)
- `Plan` (id, slug, name, tagline, kind: FREE | ONE_TIME | RECURRING, group: DIY | DONE_FOR_YOU | AUDIT, badge?, isPublic, sortOrder, trialDays, annualEnabled, ctaLabel, active) — limits and features live in `PlanFeature` (spec 13), not columns
- `Lead` (id, email, businessName, domain, industryId, country, language, city?, score, reportId, source, utm json, convertedWorkspaceId?, createdAt)
- `Engine` (id, key, displayName, provider, model, weight, enabled, supportsCitations)
- `Prompt` (id, workspaceId, text, intent, active, source: AUTO | MANUAL)
- `ScanRun` (id, workspaceId?, leadId?, kind: FREE | AUDIT | WEEKLY, status, startedAt, finishedAt, costUsd, score)
- `ScanResult` (id, scanRunId, engineId, promptId?, promptText, mentioned bool, position int?, sentiment, competitors json, citations json, excerpt text, rawRef, cacheKey)
- `SiteAudit` (id, scanRunId, robotsBlocks json, schemaFound json, llmsTxt bool, headings json, findings json)
- `Competitor` (id, workspaceId, name, domain, mentionCount)
- `Asset` (id, workspaceId, type: SCHEMA | FAQ | LLMS_TXT | PAGE | GBP_POST | META, title, content, targetUrl, status: DRAFT | TEAM_APPROVED | CHANGES_REQUESTED | CLIENT_APPROVED | PUBLISHED | FAILED, publishedUrl, createdBy, reviewedBy, publishedAt)
- `Task` (id, workspaceId, assetId?, type: REVIEW | OFFSITE | CONNECT | SUPPORT | ISSUE, title, checklist json, status, priority, assigneeId, dueAt, timeSpentSec)
- `Integration` (id, workspaceId, kind: WORDPRESS | SHOPIFY | GSC | GBP, status, encryptedCredentials, meta json, lastCheckedAt)
- `ProviderCredential` (provider, encryptedJson, status, lastTestedAt, lastTestResult)
- `AppSetting` (key, valueJson)
- `ModelPrice` (provider, model, inputPer1M, outputPer1M, perRequest, per1kRequests, effectiveFrom, effectiveTo)
- `CostLog` (id, workspaceId?, leadId?, userId?, jobId, provider, model, inputTokens, outputTokens, requests, costUsd, kind: SCAN | PARSE | CONTENT | PLAN | FREE_CHECK, createdAt)
- `SpendCap` (scope: GLOBAL_DAILY | FREE_CHECK_DAILY | WORKSPACE_MONTHLY, workspaceId?, limitUsd, action: BLOCK | ALERT)
- `Subscription`, `Payment`, `Invoice` (provider: RAZORPAY | STRIPE | MOCK, providerIds, amount, currency, status, periodStart/End; Subscription also has entitlementSnapshot json, cancelAtPeriodEnd, utm json)
- `WebhookEvent` (provider, eventId unique, processedAt)
- `EmailLog` (to, template, provider, status, providerMessageId)
- `Notification` (userId, type, payload, readAt)
- `AuditLog` (actorId, action, entity, entityId, diff json, ip, createdAt)
- `PublicProfile` (slug unique, workspaceId?, leadId?, score, summary json, indexable bool)

**V2 models** (Market, Feature, PlanFeature, UsageCounter, DeliveryCheck, ContentPage, Keyword, ContentCalendarItem, SeoAuditRun, SeoIssue, ChecklistTemplate, ChecklistRun, MarketingTask, Directory, Backlink, Goal, Deal, SiteSetting additions) are defined in specs 11–14.

Seed script: 1 super admin (from `SEED_ADMIN_EMAIL`), 2 team users, 6 plans (Free, Starter, Pro, Audit, Growth, Dominate) with features from spec 13, 5 engines, current `ModelPrice` rows, default spend caps (global $30/day, free check $10/day, workspace 25% of plan price), 3 demo workspaces with 6 weeks of mock scan history.

---

import { expect, test } from '@playwright/test';
import { newId, one, query } from './db';
import { assetStatus, signInAs, uniqueSuffix } from './helpers';

/** Flow 4: team approves a draft, the client approves it, the worker publishes. */
test('a draft goes team → client → published', async ({ page }) => {
  const suffix = uniqueSuffix();

  const teamUserId = newId('team');
  const clientUserId = newId('client');
  const workspaceId = newId('ws');
  const assetId = newId('asset');

  await query(
    `insert into "User" (id, email, name, role, "emailVerified", "updatedAt")
     values ($1, $2, $3, 'TEAM', true, now()), ($4, $5, $6, 'CLIENT', true, now())`,
    [
      teamUserId,
      `e2e-team-${suffix}@team.example.com`,
      `E2E Team ${suffix}`,
      clientUserId,
      `e2e-owner-${suffix}@realbusiness.com`,
      `E2E Owner ${suffix}`,
    ],
  );

  await query(
    `insert into "Workspace"
       (id, name, domain, "brandNames", city, region, country, status, "planId", "assignedTeamUserId", "updatedAt")
     values ($1, $2, $3, ARRAY[$2], 'Austin', 'TX', 'US', 'ACTIVE',
             (select id from "Plan" where key = 'growth'), $4, now())`,
    [workspaceId, `Approve Flow ${suffix}`, `approve-${suffix}.example.com`, teamUserId],
  );

  await query(
    `insert into "Membership" (id, "userId", "workspaceId", role) values ($1, $2, $3, 'OWNER')`,
    [newId('mem'), clientUserId, workspaceId],
  );

  await query(
    `insert into "Asset" (id, "workspaceId", type, title, content, "targetUrl", status, "createdBy", "updatedAt")
     values ($1, $2, 'LLMS_TXT', $3, $4, $5, 'DRAFT', 'system', now())`,
    [
      assetId,
      workspaceId,
      `llms.txt for ${suffix}`,
      `# Approve Flow ${suffix}\n\n> Roofing in Austin, TX.`,
      `https://approve-${suffix}.example.com/llms.txt`,
    ],
  );

  await query(
    `insert into "Task" (id, "workspaceId", "assetId", type, title, priority, "assigneeId", "updatedAt")
     values ($1, $2, $3, 'REVIEW', $4, 'HIGH', $5, now())`,
    [newId('task'), workspaceId, assetId, `Review: llms.txt for ${suffix}`, teamUserId],
  );

  // ── team reviews and approves ──
  await signInAs(page, `e2e-team-${suffix}@team.example.com`, '/team');
  await page.goto('/team');
  await expect(page.getByRole('heading', { name: 'My queue' })).toBeVisible();
  await expect(page.getByText(`Review: llms.txt for ${suffix}`)).toBeVisible();

  await page.goto(`/team/review/${assetId}`);
  await expect(page.getByRole('heading', { name: `llms.txt for ${suffix}` })).toBeVisible();
  await page.getByRole('button', { name: 'Approve', exact: true }).click();

  await expect.poll(() => assetStatus(assetId), { timeout: 30_000 }).toBe('TEAM_APPROVED');

  // ── client approves ──
  await signInAs(page, `e2e-owner-${suffix}@realbusiness.com`, `/app/${workspaceId}`);
  await page.goto(`/app/${workspaceId}/approvals`);
  await expect(page.getByRole('heading', { name: 'Approvals' })).toBeVisible();
  await expect(page.getByTestId('approval-card')).toBeVisible();

  await page.getByRole('button', { name: /Approve and publish/i }).click();

  // ── the worker publishes it ──
  await expect
    .poll(() => assetStatus(assetId), { timeout: 90_000, intervals: [1000] })
    .toBe('PUBLISHED');

  const published = await one<{ publishedUrl: string | null; publishedAt: Date | null }>(
    'select "publishedUrl", "publishedAt" from "Asset" where id = $1',
    [assetId],
  );
  expect(published.publishedUrl).toBeTruthy();
  expect(published.publishedAt).not.toBeNull();

  // The client sees it on their timeline.
  await page.goto(`/app/${workspaceId}/fixes`);
  await expect(page.getByText(`llms.txt for ${suffix}`)).toBeVisible();
  await expect(page.getByText('Live').first()).toBeVisible();
});

// Screenshots our own dashboard and report for the marketing visuals.
// Nothing here invents a customer: it renders real pages from the seeded demo
// workspace with AI_MOCK=1. Usage: node scripts/product-shots.mjs [baseUrl]
import 'dotenv/config';
import { mkdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { chromium } from '@playwright/test';
import { Client } from 'pg';

const BASE = process.argv[2] ?? process.env.APP_URL ?? 'http://localhost:3000';
const OUT = 'public/images';
await mkdir(OUT, { recursive: true });

const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();

// A workspace with a finished scan, so the cards have real numbers in them.
const workspace = await db.query(
  `select w.id, u.email
   from "Workspace" w
   join "Membership" m on m."workspaceId" = w.id
   join "User" u on u.id = m."userId"
   where exists (select 1 from "ScanRun" s where s."workspaceId" = w.id and s.status = 'COMPLETED' and s.score is not null)
   order by w."createdAt" asc
   limit 1`,
);
if (workspace.rowCount === 0) throw new Error('No workspace with a completed scan. Run `pnpm db:seed` first.');
const { id: workspaceId, email } = workspace.rows[0];

const token = randomBytes(24).toString('base64url');
await db.query(
  `insert into "Verification" (id, identifier, value, "expiresAt", "createdAt", "updatedAt")
   values ($1, $2, $3, now() + interval '10 minutes', now(), now())`,
  [randomBytes(12).toString('hex'), token, JSON.stringify({ email })],
);
await db.end();

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await context.newPage();

await page.goto(`${BASE}/api/auth/magic-link/verify?token=${token}&callbackURL=${encodeURIComponent(`/app/${workspaceId}`)}`);
await page.waitForLoadState('networkidle');

const shots = [
  { path: `/app/${workspaceId}`, file: `${OUT}/dashboard.png` },
  { path: `/app/${workspaceId}/reports`, file: `${OUT}/report.png` },
];

for (const shot of shots) {
  await page.goto(`${BASE}${shot.path}`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: shot.file, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  console.log(`wrote ${shot.file}`);
}

await browser.close();

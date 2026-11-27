import { afterAll, describe, expect, it } from 'vitest';
import { parseCsv, parseMarkdownTable, toCsv } from '@/lib/growth/csv';
import { isoWeekKey, localDateKey, periodKey } from '@/lib/growth/period';
import { scoreLead } from '@/lib/leads/events';
import { canPublish } from '@/lib/seo/brief';
import { currentCode, decryptSecret, encryptSecret, generateSecret, otpauthUrl, signMfa, verifyCode, verifyMfa } from '@/lib/security/totp';
import { keyFingerprint } from '@/lib/security/rotate';
import { setChecklistItem, listChecklist } from '@/lib/checklists';
import { prisma } from '@/lib/db';

describe('playbook parsing', () => {
  it('reads quoted CSV fields and round-trips', () => {
    const rows = parseCsv('tab,title,detail\nSEO,Check the score,"Open SEO, then do the first item"\n');
    expect(rows).toEqual([{ tab: 'SEO', title: 'Check the score', detail: 'Open SEO, then do the first item' }]);
    expect(toCsv(rows)).toContain('"Open SEO, then do the first item"');
  });

  it('reads a markdown table under a heading', () => {
    const markdown = ['## 90-day plan', '| Week | Task |', '|---|---|', '| 0 | Finish launch |', '| 1 | Directories |', '', '## Rules', 'no'].join('\n');
    expect(parseMarkdownTable(markdown, '90-day plan')).toEqual([
      { Week: '0', Task: 'Finish launch' },
      { Week: '1', Task: 'Directories' },
    ]);
    expect(parseMarkdownTable(markdown, 'Missing heading')).toEqual([]);
  });
});

describe('checklist periods', () => {
  it('builds day, week, month and launch keys', () => {
    expect(periodKey('DAILY', '2026-09-22')).toBe('d:2026-09-22');
    expect(periodKey('WEEKLY', '2026-09-22')).toBe('w:2026-W39');
    expect(periodKey('MONTHLY', '2026-09-22')).toBe('m:2026-09');
    expect(periodKey('LAUNCH', '2026-09-22')).toBe('launch');
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
  });

  it('uses the site timezone for the day boundary', () => {
    const lateUtc = new Date('2026-09-22T20:30:00Z');
    expect(localDateKey(lateUtc, 'UTC')).toBe('2026-09-22');
    expect(localDateKey(lateUtc, 'Asia/Kolkata')).toBe('2026-09-23');
    expect(localDateKey(lateUtc, 'America/Los_Angeles')).toBe('2026-09-22');
  });
});

describe('lead scoring', () => {
  const base = {
    visibilityScore: 30,
    convertedWorkspaceId: null,
    emailVerifiedAt: null,
    createdAt: new Date('2026-09-20T00:00:00Z'),
    now: new Date('2026-09-22T00:00:00Z'),
  };

  it('marks a low-score lead that read the report and pricing as hot', () => {
    const scored = scoreLead({
      ...base,
      events: [
        { type: 'report_view', createdAt: new Date('2026-09-21T10:00:00Z') },
        { type: 'pricing_view', createdAt: new Date('2026-09-21T10:05:00Z') },
      ],
    });
    expect(scored.hot).toBe(true);
    expect(scored.score).toBeGreaterThanOrEqual(70);
    expect(scored.reasons).toContain('Viewed pricing');
  });

  it('marks a stalled checkout as hot even with a good score', () => {
    const scored = scoreLead({
      ...base,
      visibilityScore: 85,
      events: [{ type: 'checkout_start', createdAt: new Date('2026-09-20T00:00:00Z') }],
    });
    expect(scored.hot).toBe(true);
    expect(scored.reasons.some((reason) => reason.includes('not paid'))).toBe(true);
  });

  it('never marks a converted lead as hot', () => {
    const scored = scoreLead({
      ...base,
      convertedWorkspaceId: 'ws_1',
      events: [
        { type: 'report_view', createdAt: new Date('2026-09-21T10:00:00Z') },
        { type: 'pricing_view', createdAt: new Date('2026-09-21T10:05:00Z') },
      ],
    });
    expect(scored.hot).toBe(false);
  });
});

describe('publish gate', () => {
  it('holds guides, blog posts and alternatives until a person reviews them', () => {
    expect(canPublish({ type: 'GUIDE', humanReviewed: false, lintScore: 100 }).ok).toBe(false);
    expect(canPublish({ type: 'GUIDE', humanReviewed: true, lintScore: 70 }).ok).toBe(false);
    expect(canPublish({ type: 'GUIDE', humanReviewed: true, lintScore: 90 }).ok).toBe(true);
    expect(canPublish({ type: 'CITY', humanReviewed: false, lintScore: null }).ok).toBe(true);
  });
});

describe('two-factor authentication', () => {
  it('generates a base32 secret that round-trips through encryption', () => {
    const secret = generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(decryptSecret(encryptSecret(secret))).toBe(secret);
  });

  it('accepts the current code and rejects a wrong one', () => {
    const secret = generateSecret();
    const at = new Date('2026-09-22T10:00:00Z');
    const code = currentCode(secret, at);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyCode(secret, code, at)).toBe(true);
    expect(verifyCode(secret, '000000', at)).toBe(code === '000000');
    // Outside the drift window.
    expect(verifyCode(secret, code, new Date(at.getTime() + 5 * 60_000))).toBe(false);
  });

  it('builds an otpauth URL and signs the session marker', () => {
    const secret = generateSecret();
    const url = otpauthUrl({ secret, email: 'admin@example.com', issuer: 'BrandStudio360' });
    expect(url.startsWith('otpauth://totp/BrandStudio360%3Aadmin%40example.com?')).toBe(true);
    expect(url).toContain(`secret=${secret}`);
    const marker = signMfa('session-token');
    expect(verifyMfa('session-token', marker)).toBe(true);
    expect(verifyMfa('other-token', marker)).toBe(false);
    expect(verifyMfa('session-token', undefined)).toBe(false);
  });

  it('fingerprints encryption keys deterministically', () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    expect(keyFingerprint(key)).toBe(keyFingerprint(key));
    expect(keyFingerprint(key)).not.toBe(keyFingerprint(Buffer.alloc(32, 8).toString('base64')));
    expect(keyFingerprint(key)).toHaveLength(16);
  });
});

describe('checklist runs (database)', () => {
  const title = `Test item ${Date.now()}`;
  afterAll(async () => {
    await prisma.checklistTemplate.deleteMany({ where: { title } });
  });

  it('records a tick for the current period and shows it as done', async () => {
    const template = await prisma.checklistTemplate.create({
      data: { tab: 'SEO', frequency: 'DAILY', title, detail: 'unit test', order: 999 },
    });

    const before = await listChecklist('SEO');
    expect(before.find((item) => item.id === template.id)?.done).toBe(false);

    await setChecklistItem({ templateId: template.id, done: true, userId: null });
    const after = await listChecklist('SEO');
    expect(after.find((item) => item.id === template.id)?.done).toBe(true);

    await setChecklistItem({ templateId: template.id, done: false, userId: null });
    const undone = await listChecklist('SEO');
    expect(undone.find((item) => item.id === template.id)?.done).toBe(false);
  });
});

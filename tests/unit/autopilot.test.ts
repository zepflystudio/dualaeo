import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The chain hands approved assets to pg-boss; the queue itself is not under test here.
const enqueued: { queue: string; data: unknown }[] = [];
vi.mock('@/jobs/boss', () => ({
  enqueue: vi.fn(async (queue: string, data: unknown) => {
    enqueued.push({ queue, data });
    return 'job-id';
  }),
}));

import { prisma } from '@/lib/db';
import { canActorTransition } from '@/lib/assets/transition';
import { faqHtml, faqJsonLd, localBusinessSchema, type Subject } from '@/lib/assets/generate';
import { modelFor, parseJsonObject, providerOrder } from '@/lib/ai/text';
import { pickFactPages, profileFacts } from '@/lib/autopilot/facts';
import { deterministicChecks, parseBannedPhrases, similarity, type GateContext } from '@/lib/autopilot/quality';
import { rebuildFaqBlock, runAutopilotForAsset } from '@/lib/autopilot/run';
import { mockFaqs, mockGbpPost, mockPage } from '@/lib/autopilot/writer';
import { describeDb, uniqueSuffix } from '../helpers/db';

const SUBJECT: Subject = {
  workspaceId: 'ws_test',
  name: 'Summit Roofing',
  domain: 'summitroofing.example',
  industry: 'roofing',
  city: 'Austin',
  region: 'TX',
  country: 'US',
  isLocal: true,
  language: 'en',
  phone: null,
  brandNames: ['Summit Roofing'],
} as unknown as Subject;

const FACTS = profileFacts(SUBJECT);

const CONTEXT: GateContext = {
  brandName: SUBJECT.name,
  domain: SUBJECT.domain,
  facts: FACTS,
  published: [],
  bannedPhrases: parseBannedPhrases('[error]\ndelve\nleverage\n[warn]\nvery'),
};

const errors = (issues: { severity: string; code: string }[]) => issues.filter((issue) => issue.severity === 'error').map((issue) => issue.code);

describe('provider routing', () => {
  it('sends long writing to Claude first and short tasks to ChatGPT first', () => {
    const all = { anthropic: true, openai: true, openrouter: true };
    expect(providerOrder('long', all)).toEqual(['anthropic', 'openai', 'openrouter']);
    expect(providerOrder('short', all)).toEqual(['openai', 'anthropic', 'openrouter']);
  });

  it('skips providers that have no key', () => {
    expect(providerOrder('long', { anthropic: false, openai: true, openrouter: true })).toEqual(['openai', 'openrouter']);
    expect(providerOrder('short', { anthropic: false, openai: false, openrouter: false })).toEqual([]);
  });

  it('uses the admin model for long-form and a cheaper default for short tasks', () => {
    expect(modelFor('anthropic', 'long', { model: 'claude-opus-5-5' })).toBe('claude-opus-5-5');
    expect(modelFor('anthropic', 'short', { model: 'claude-opus-5-5' })).toBe('claude-haiku-5-5');
    expect(modelFor('openrouter', 'long', { contentModel: 'x/y' })).toBe('x/y');
  });

  it('reads a JSON object wrapped in prose or code fences', () => {
    expect(parseJsonObject<{ a: number }>('Sure:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 });
    expect(parseJsonObject('no json here')).toBeNull();
  });
});

describe('quality gate (deterministic rules)', () => {
  it('passes every mock draft the writer produces, so AI_MOCK runs the chain end to end', () => {
    const prompts = ['best roofer in austin', 'how much does a roof replacement cost in austin'];
    const faqs = mockFaqs(SUBJECT, FACTS, prompts);
    expect(errors(deterministicChecks('FAQ', `${faqHtml(faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(faqs)}`, CONTEXT))).toEqual([]);
    expect(errors(deterministicChecks('PAGE', mockPage(SUBJECT, FACTS, prompts), CONTEXT))).toEqual([]);
    expect(errors(deterministicChecks('GBP_POST', mockGbpPost(SUBJECT, FACTS, prompts[0]), CONTEXT))).toEqual([]);
    expect(errors(deterministicChecks('SCHEMA', localBusinessSchema(SUBJECT), CONTEXT))).toEqual([]);
  });

  it('fails reviewer placeholders', () => {
    const draft = `${mockPage(SUBJECT, FACTS, ['q'])}\n\n[Reviewer: add a true detail]`;
    expect(errors(deterministicChecks('PAGE', draft, CONTEXT))).toContain('placeholder');
  });

  it('fails ranking promises and banned phrases', () => {
    const page = mockPage(SUBJECT, FACTS, ['q']);
    expect(errors(deterministicChecks('PAGE', `${page}\nWe guarantee you will be #1 on ChatGPT.`, CONTEXT))).toContain('ranking_promise');
    expect(errors(deterministicChecks('PAGE', `${page}\nWe delve into roofing.`, CONTEXT))).toContain('banned_phrase');
  });

  it('fails broken JSON-LD and schema pointing at another domain', () => {
    expect(errors(deterministicChecks('SCHEMA', '{"@type": "Organization"', CONTEXT))).toContain('jsonld_parse');
    const foreign = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Organization', url: 'https://other.example' });
    expect(errors(deterministicChecks('SCHEMA', foreign, CONTEXT))).toContain('jsonld_url');
  });

  it('fails a near-copy of something already published', () => {
    const page = mockPage(SUBJECT, FACTS, ['q1', 'q2']);
    expect(similarity(page, page)).toBe(1);
    expect(errors(deterministicChecks('PAGE', page, { ...CONTEXT, published: [page] }))).toContain('duplicate');
  });

  it('fails meta descriptions that are too short', () => {
    expect(errors(deterministicChecks('META', 'Roofing.', CONTEXT))).toContain('too_short');
  });

  it('only reads the [error] section of the banned list', () => {
    expect(parseBannedPhrases('# comment\n[error]\nDelve\n\n[warn]\nvery')).toEqual(['delve']);
  });
});

describe('autopilot helpers', () => {
  it('lets the autopilot actor approve, but never publish', () => {
    expect(canActorTransition('TEAM_APPROVED', 'autopilot')).toBe(true);
    expect(canActorTransition('CLIENT_APPROVED', 'autopilot')).toBe(true);
    expect(canActorTransition('CHANGES_REQUESTED', 'autopilot')).toBe(true);
    expect(canActorTransition('PUBLISHED', 'autopilot')).toBe(false);
  });

  it('rebuilds FAQ JSON-LD from rewritten HTML', () => {
    const rebuilt = rebuildFaqBlock('<h3>Do you work weekends?</h3>\n<p>Yes, on Saturdays.</p>\n\n<!-- JSON-LD -->\n{"stale": true}');
    const jsonld = JSON.parse(rebuilt.split('<!-- JSON-LD -->')[1]) as { mainEntity: { name: string }[] };
    expect(jsonld.mainEntity[0].name).toBe('Do you work weekends?');
  });

  it('picks same-site pages that describe the business', () => {
    const pages = pickFactPages('https://acme.example/', [
      '/about-us',
      'https://acme.example/services/roof-repair#top',
      'https://elsewhere.example/about',
      '/blog/some-post',
      'mailto:hi@acme.example',
      '/contact',
    ]);
    expect(pages).toEqual([
      'https://acme.example/about-us',
      'https://acme.example/services/roof-repair',
      'https://acme.example/contact',
    ]);
  });
});

describeDb('autopilot chain (database)', () => {
  const suffix = uniqueSuffix();
  let workspaceId = '';

  beforeAll(async () => {
    const workspace = await prisma.workspace.create({
      data: {
        name: `Autopilot Roofing ${suffix}`,
        domain: `autopilot-${suffix}.example`,
        country: 'US',
        city: 'Austin',
        isLocalBusiness: true,
        autopilotMode: 'AUTOPILOT',
        // Fresh facts, so the test never crawls the network.
        brandFacts: { ...FACTS, summary: 'Autopilot Roofing repairs and replaces roofs in Austin, TX.' },
        brandFactsAt: new Date(),
      },
    });
    workspaceId = workspace.id;
  });

  afterAll(async () => {
    await prisma.workspace.delete({ where: { id: workspaceId } }).catch(() => undefined);
  });

  it('approves a clean draft and hands it to the publish queue', async () => {
    const faqs = mockFaqs({ ...SUBJECT, workspaceId, name: `Autopilot Roofing ${suffix}` }, FACTS, ['best roofer in austin']);
    const asset = await prisma.asset.create({
      data: { workspaceId, type: 'FAQ', title: 'FAQ', content: `${faqHtml(faqs)}\n\n<!-- JSON-LD -->\n${faqJsonLd(faqs)}` },
    });

    const outcome = await runAutopilotForAsset(asset.id);
    expect(outcome.status).toBe('approved');

    const stored = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(stored.status).toBe('CLIENT_APPROVED');
    expect(stored.reviewedBy).toBe('autopilot');
    expect(enqueued.some((job) => job.queue === 'publish-asset' && (job.data as { assetId: string }).assetId === asset.id)).toBe(true);

    const events = await prisma.autopilotEvent.findMany({ where: { workspaceId, assetId: asset.id } });
    expect(events.map((event) => event.kind)).toContain('asset.approved');
  });

  it('holds back a draft that still fails after one rewrite and opens an issue', async () => {
    const asset = await prisma.asset.create({
      data: { workspaceId, type: 'SCHEMA', title: 'Broken schema', content: '{"@type": "Organization"' },
    });

    const outcome = await runAutopilotForAsset(asset.id);
    expect(outcome.status).toBe('held');

    const stored = await prisma.asset.findUniqueOrThrow({ where: { id: asset.id } });
    expect(stored.status).toBe('CHANGES_REQUESTED');
    const issue = await prisma.task.findFirst({ where: { assetId: asset.id, type: 'ISSUE' } });
    expect(issue?.title).toContain('Autopilot held back');
  });

  it('does nothing when the workspace is on manual mode', async () => {
    await prisma.workspace.update({ where: { id: workspaceId }, data: { autopilotMode: 'MANUAL' } });
    const asset = await prisma.asset.create({ data: { workspaceId, type: 'LLMS_TXT', title: 'llms', content: '# x' } });
    const outcome = await runAutopilotForAsset(asset.id);
    expect(outcome).toEqual({ status: 'skipped', reason: 'autopilot is off' });
    await prisma.workspace.update({ where: { id: workspaceId }, data: { autopilotMode: 'AUTOPILOT' } });
  });
});

import { describe, expect, it } from 'vitest';
import { extractCompetitors, listLines, parseDeterministic } from '@/lib/scan/parser';
import { resultScore, scoreBand, scoreByEngine, visibilityScore } from '@/lib/scan/scorer';
import { renderTemplates, templatesFor } from '@/lib/scan/prompts';
import { mockAnswer } from '@/engines/mock';
import type { ScanSubject } from '@/engines/types';
import {
  CITATION_ONLY,
  NEGATIVE_MENTION,
  PROSE_ONLY,
  RANKED_WITHOUT_BRAND,
  RANKED_WITH_BRAND,
} from '../fixtures/answers';

const subject: ScanSubject = {
  brandNames: ['Summit Roofing', 'Summit Roofing & Exteriors'],
  domain: 'summitroofing.example.com',
  name: 'Summit Roofing',
  industry: 'roofing',
  country: 'US',
  region: 'TX',
  city: 'Austin',
  language: 'en',
  isLocal: true,
  competitors: ['Lone Star Roofers', 'Texas Peak Roofing'],
};

describe('deterministic parser', () => {
  it('finds the brand and its rank without any AI call', () => {
    const parsed = parseDeterministic({ text: RANKED_WITH_BRAND, citations: [], subject });
    expect(parsed.mentioned).toBe(true);
    expect(parsed.position).toBe(1);
    expect(parsed.sentiment).toBe('POSITIVE');
    expect(parsed.confident).toBe(true);
    expect(parsed.usedLlm).toBe(false);
  });

  it('records an absence confidently when the answer is a clean list', () => {
    const parsed = parseDeterministic({ text: RANKED_WITHOUT_BRAND, citations: [], subject });
    expect(parsed.mentioned).toBe(false);
    expect(parsed.position).toBeNull();
    expect(parsed.sentiment).toBe('ABSENT');
    expect(parsed.confident).toBe(true);
  });

  it('flags a prose-only mention as ambiguous so the cheap model decides', () => {
    const parsed = parseDeterministic({ text: PROSE_ONLY, citations: [], subject });
    expect(parsed.mentioned).toBe(true);
    expect(parsed.position).toBeNull();
    expect(parsed.confident).toBe(false);
  });

  it('detects a negative mention', () => {
    const parsed = parseDeterministic({ text: NEGATIVE_MENTION, citations: [], subject });
    expect(parsed.mentioned).toBe(true);
    expect(parsed.sentiment).toBe('NEGATIVE');
  });

  it('counts a citation to the domain as a mention', () => {
    const parsed = parseDeterministic({
      text: CITATION_ONLY,
      citations: [{ url: 'https://summitroofing.example.com/austin', title: 'Summit' }],
      subject,
    });
    expect(parsed.mentioned).toBe(true);
    expect(parsed.confident).toBe(false);
  });

  it('matches brands whose suffix the assistant dropped', () => {
    const parsed = parseDeterministic({
      text: '1. **Summit** — roofing in Austin.\n2. **Lone Star Roofers** — storm work.',
      citations: [],
      subject: { ...subject, brandNames: ['Summit Roofing Services LLC'] },
    });
    expect(parsed.mentioned).toBe(true);
    expect(parsed.position).toBe(1);
  });

  it('lists competitors in rank order and excludes the business itself', () => {
    const competitors = extractCompetitors(RANKED_WITH_BRAND, subject);
    expect(competitors).toEqual(['Lone Star Roofers', 'Texas Peak Roofing']);
  });

  it('reads numbered and bulleted lists alike', () => {
    expect(listLines('1. One\n2. Two')).toHaveLength(2);
    expect(listLines('- One\n* Two\n• Three')).toHaveLength(3);
    expect(listLines('No list here.')).toHaveLength(0);
  });
});

describe('scoring', () => {
  it('scores a single result by rank', () => {
    expect(resultScore({ mentioned: true, position: 1, sentiment: 'POSITIVE' })).toBe(1);
    expect(resultScore({ mentioned: true, position: 3, sentiment: 'POSITIVE' })).toBe(0.7);
    expect(resultScore({ mentioned: true, position: 7, sentiment: 'POSITIVE' })).toBe(0.4);
    expect(resultScore({ mentioned: true, position: null, sentiment: 'NEUTRAL' })).toBe(0.2);
    expect(resultScore({ mentioned: true, position: 2, sentiment: 'NEGATIVE' })).toBe(0.2);
    expect(resultScore({ mentioned: false, position: null, sentiment: 'ABSENT' })).toBe(0);
  });

  it('weights engines against each other', () => {
    const score = visibilityScore([
      { engineWeight: 3, mentioned: true, position: 1, sentiment: 'POSITIVE' },
      { engineWeight: 1, mentioned: false, position: null, sentiment: 'ABSENT' },
    ]);
    // 3*1.0 earned of 4 possible.
    expect(score).toBe(75);
  });

  it('is 0 with no results and 100 when every engine ranks the business first', () => {
    expect(visibilityScore([])).toBe(0);
    expect(
      visibilityScore([
        { engineWeight: 2, mentioned: true, position: 1, sentiment: 'POSITIVE' },
        { engineWeight: 3, mentioned: true, position: 1, sentiment: 'POSITIVE' },
      ]),
    ).toBe(100);
  });

  it('breaks the score down per engine, ignoring cross-engine weights', () => {
    const breakdown = scoreByEngine([
      { engineId: 'e1', engineKey: 'chatgpt', displayName: 'ChatGPT', engineWeight: 3, mentioned: true, position: 1, sentiment: 'POSITIVE' },
      { engineId: 'e2', engineKey: 'gemini', displayName: 'Gemini', engineWeight: 1, mentioned: false, position: null, sentiment: 'ABSENT' },
    ]);
    expect(breakdown[0]).toMatchObject({ engineKey: 'chatgpt', score: 100, mentionRate: 1 });
    expect(breakdown[1]).toMatchObject({ engineKey: 'gemini', score: 0, mentionRate: 0 });
  });

  it('labels the score for the dashboard', () => {
    expect(scoreBand(80).tone).toBe('good');
    expect(scoreBand(50).tone).toBe('ok');
    expect(scoreBand(25).tone).toBe('warn');
    expect(scoreBand(5).tone).toBe('bad');
  });
});

describe('prompt templates', () => {
  const local = { industry: 'hvac company', country: 'US', region: 'AZ', city: 'Phoenix', isLocal: true, language: 'en' };

  it('puts the city in local prompts', () => {
    const prompts = renderTemplates(['best {industry} in {place}', 'who fixes {industry} in {city}'], local);
    expect(prompts).toEqual(['best hvac company in Phoenix, AZ', 'who fixes hvac company in Phoenix']);
  });

  it('uses the country, never a city, for non-local businesses', () => {
    const prompts = renderTemplates(['best {industry} in {place}'], {
      ...local,
      industry: 'saas tool',
      country: 'GB',
      city: 'London',
      isLocal: false,
    });
    expect(prompts).toEqual(['best saas tool in the United Kingdom']);
  });

  it('falls back to default templates when an industry has none', () => {
    const prompts = renderTemplates(templatesFor({ promptTemplates: [] }), local);
    expect(prompts.length).toBeGreaterThanOrEqual(8);
    expect(prompts.every((prompt) => !prompt.includes('{'))).toBe(true);
  });
});

describe('mock engine answers', () => {
  const engine = {
    id: 'e1',
    key: 'chatgpt',
    displayName: 'ChatGPT',
    provider: 'openrouter',
    model: 'openai/gpt-4o-mini',
    weight: 3,
    supportsCitations: false,
  };

  it('is deterministic for the same engine, prompt and business', () => {
    const a = mockAnswer(engine, { prompt: 'best roofer in austin', locale: 'en-US' }, subject);
    const b = mockAnswer(engine, { prompt: 'best roofer in austin', locale: 'en-US' }, subject);
    expect(a.text).toBe(b.text);
  });

  it('produces answers the deterministic parser can read', () => {
    const answer = mockAnswer(engine, { prompt: 'best roofer in austin', locale: 'en-US' }, subject);
    const parsed = parseDeterministic({ text: answer.text, citations: answer.citations, subject });
    expect(parsed.competitors.length).toBeGreaterThan(0);
    expect(answer.usage.inputTokens).toBeGreaterThan(0);
  });

  it('only returns citations for engines that support them', () => {
    expect(mockAnswer(engine, { prompt: 'p', locale: 'en-US' }, subject).citations).toHaveLength(0);
    expect(
      mockAnswer({ ...engine, supportsCitations: true }, { prompt: 'p', locale: 'en-US' }, subject)
        .citations.length,
    ).toBeGreaterThan(0);
  });
});

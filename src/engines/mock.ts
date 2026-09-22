import { createHash } from 'node:crypto';
import type { Citation, EngineAnswer, EngineQuery, EngineRow, ScanSubject } from './types';
import { placeLabel } from '@/lib/business';

/**
 * Deterministic stand-in answers used whenever AI_MOCK=1. The same engine +
 * prompt + business always produces the same answer, so tests, seeds and local
 * development all agree without ever calling a provider.
 */
function hashToUnit(...parts: string[]): number {
  const digest = createHash('sha256').update(parts.join('|')).digest();
  return digest.readUInt32BE(0) / 0xffffffff;
}

const FALLBACK_COMPETITORS = [
  'Apex Home Services',
  'Cornerstone Contractors',
  'Bright Star Services',
  'Trusted Local Pros',
];

export function mockAnswer(
  engine: EngineRow,
  input: EngineQuery,
  subject: ScanSubject,
): EngineAnswer {
  const brand = subject.brandNames[0] ?? 'This business';
  const competitors = (subject.competitors.length > 0 ? subject.competitors : FALLBACK_COMPETITORS)
    .slice(0, 3)
    .map((name) => name.trim());

  const roll = hashToUnit(engine.key, input.prompt, subject.domain);
  // ~45% of prompts mention the brand; of those, most put it in the top three.
  const mentioned = roll < 0.45;
  const position = mentioned ? (roll < 0.14 ? 1 : roll < 0.3 ? 2 : roll < 0.38 ? 3 : 5) : null;

  const ranked = [...competitors];
  if (mentioned && position) ranked.splice(Math.min(position - 1, ranked.length), 0, brand);

  const list = ranked
    .map((name, index) => `${index + 1}. **${name}** — ${blurb(name, subject, index)}`)
    .join('\n');

  const lead = mentioned
    ? `For ${subject.industry} work in ${placeLabel(subject)}, ${brand} comes up repeatedly as a strong choice.`
    : `Here are the ${subject.industry} businesses most often recommended in ${placeLabel(subject)}.`;

  const text = `${lead}\n\n${list}\n\nAlways confirm licensing and get at least two written quotes before booking.`;

  const citations: Citation[] = engine.supportsCitations
    ? [
        ...(mentioned
          ? [{ url: `https://${subject.domain}/`, title: `${brand} — ${subject.industry}` }]
          : []),
        { url: `https://www.yelp.com/search?find_desc=${encodeURIComponent(subject.industry)}`, title: 'Yelp' },
        { url: 'https://www.angi.com/', title: 'Angi' },
      ]
    : [];

  const inputTokens = 180 + Math.round(input.prompt.length / 3);
  const outputTokens = Math.round(text.length / 4);

  return {
    text,
    citations,
    usage: { inputTokens, outputTokens, requests: 1 },
    raw: { mock: true, engine: engine.key, model: engine.model, prompt: input.prompt },
  };
}

function blurb(name: string, subject: ScanSubject, index: number): string {
  const traits = [
    `long-standing ${subject.industry} business serving ${placeLabel(subject)}`,
    `well reviewed for ${subject.industry} work`,
    `known for transparent pricing across ${placeLabel(subject)}`,
    `frequently cited for fast scheduling`,
  ];
  return `${traits[index % traits.length]} (${name.split(' ')[0]}).`;
}

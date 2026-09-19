import type { Sentiment } from '@/generated/prisma/enums';

export type ScorableResult = {
  engineWeight: number;
  mentioned: boolean;
  position: number | null;
  sentiment: Sentiment;
};

/**
 * Per-result visibility, 0–1:
 *   first mention 1.0 · top-3 0.7 · mentioned 0.4 ·
 *   described but not recommended 0.2 · absent 0
 */
export function resultScore(result: Pick<ScorableResult, 'mentioned' | 'position' | 'sentiment'>) {
  if (!result.mentioned) return 0;
  if (result.sentiment === 'NEGATIVE') return 0.2;
  if (result.position === 1) return 1;
  if (result.position !== null && result.position <= 3) return 0.7;
  // In the prose but never ranked, or hedged as an afterthought.
  if (result.position === null && result.sentiment !== 'POSITIVE') return 0.2;
  return 0.4;
}

/** Visibility score 0–100, weighted by `Engine.weight`. */
export function visibilityScore(results: ScorableResult[]): number {
  if (results.length === 0) return 0;
  let earned = 0;
  let possible = 0;
  for (const result of results) {
    const weight = Math.max(0, result.engineWeight);
    earned += weight * resultScore(result);
    possible += weight;
  }
  if (possible === 0) return 0;
  return Math.round((earned / possible) * 100);
}

export type EngineBreakdown = {
  engineId: string;
  engineKey: string;
  displayName: string;
  score: number;
  mentionRate: number;
  results: number;
};

export function scoreByEngine(
  results: (ScorableResult & { engineId: string; engineKey: string; displayName: string })[],
): EngineBreakdown[] {
  const groups = new Map<string, typeof results>();
  for (const result of results) {
    const list = groups.get(result.engineId) ?? [];
    list.push(result);
    groups.set(result.engineId, list);
  }

  return [...groups.entries()]
    .map(([engineId, list]) => ({
      engineId,
      engineKey: list[0].engineKey,
      displayName: list[0].displayName,
      // Within one engine every result carries the same weight.
      score: visibilityScore(list.map((r) => ({ ...r, engineWeight: 1 }))),
      mentionRate: list.filter((r) => r.mentioned).length / list.length,
      results: list.length,
    }))
    .sort((a, b) => b.score - a.score);
}

export function scoreBand(score: number): { label: string; tone: 'bad' | 'warn' | 'ok' | 'good' } {
  if (score >= 70) return { label: 'Strong', tone: 'good' };
  if (score >= 45) return { label: 'Competitive', tone: 'ok' };
  if (score >= 20) return { label: 'Slipping', tone: 'warn' };
  return { label: 'Invisible', tone: 'bad' };
}

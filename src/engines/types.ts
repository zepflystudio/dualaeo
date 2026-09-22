import type { CallAttribution } from '@/lib/ai/call';
import type { BusinessSubject } from '@/lib/business';
import type { Usage } from '@/lib/cost/pricing';
import type { CostKind } from '@/generated/prisma/enums';

export type Citation = { url: string; title: string };

export type EngineQuery = {
  prompt: string;
  locale: string;
  maxTokens?: number;
};

/** What every adapter returns, whatever the provider underneath. */
export type EngineAnswer = {
  text: string;
  citations: Citation[];
  usage: Usage;
  raw: unknown;
};

export type EngineRow = {
  id: string;
  key: string;
  displayName: string;
  provider: string;
  model: string;
  weight: number;
  supportsCitations: boolean;
};

/** The business the prompts are about — also drives deterministic mock answers. */
export type ScanSubject = BusinessSubject & {
  brandNames: string[];
  competitors: string[];
};

export type EngineContext = {
  subject: ScanSubject;
  attribution: CallAttribution;
  costKind: CostKind;
  cacheKey?: string;
  cacheTtlSeconds?: number;
  /** DataForSEO: `live` for the free check, `standard` (polled) for weekly jobs. */
  mode?: 'live' | 'standard';
};

export type EngineResult = EngineAnswer & {
  costUsd: number;
  cached: boolean;
};

export interface EngineAdapter {
  provider: string;
  query(engine: EngineRow, input: EngineQuery, ctx: EngineContext): Promise<EngineResult>;
}

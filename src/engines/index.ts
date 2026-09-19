import { dataForSeoAdapter } from './dataforseo';
import { openRouterAdapter } from './openrouter';
import { perplexityAdapter } from './perplexity';
import type { EngineAdapter } from './types';

const ADAPTERS: EngineAdapter[] = [openRouterAdapter, perplexityAdapter, dataForSeoAdapter];

const byProvider = new Map(ADAPTERS.map((adapter) => [adapter.provider, adapter]));

export class UnknownEngineProvider extends Error {
  constructor(provider: string) {
    super(`No engine adapter for provider "${provider}".`);
    this.name = 'UnknownEngineProvider';
  }
}

export function getAdapter(provider: string): EngineAdapter {
  const adapter = byProvider.get(provider);
  if (!adapter) throw new UnknownEngineProvider(provider);
  return adapter;
}

export function hasAdapter(provider: string): boolean {
  return byProvider.has(provider);
}

/** How many prompts one provider may have in flight at a time. */
export const PROVIDER_CONCURRENCY: Record<string, number> = {
  openrouter: 4,
  perplexity: 2,
  dataforseo: 3,
};

export * from './types';
export { mockAnswer } from './mock';

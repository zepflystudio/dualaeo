import { getSetting, SETTING_KEYS } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';

/** Every free-check number is an admin setting (spec 12.1), stored in `AppSetting.freeCheck`. */
export type FreeCheckSettings = {
  /** Master switch; the SiteSetting kill switch also turns it off. */
  enabled: boolean;
  promptCount: number;
  /** Engine keys, in order. */
  engines: string[];
  cacheTtlDays: number;
};

export const FREE_CHECK_DEFAULTS: FreeCheckSettings = {
  enabled: true,
  promptCount: 3,
  engines: ['perplexity', 'chatgpt', 'google_ai_overviews'],
  cacheTtlDays: 7,
};

export async function getFreeCheckSettings(): Promise<FreeCheckSettings> {
  const [stored, site] = await Promise.all([
    getSetting<Partial<FreeCheckSettings>>(SETTING_KEYS.freeCheck, {}).catch(() => ({})),
    getSiteSettings().catch(() => null),
  ]);
  const merged = { ...FREE_CHECK_DEFAULTS, ...stored };
  return {
    enabled: merged.enabled !== false && site?.flags.freeCheck !== false,
    promptCount: Math.max(1, Math.min(10, Math.round(Number(merged.promptCount) || FREE_CHECK_DEFAULTS.promptCount))),
    engines: Array.isArray(merged.engines) && merged.engines.length ? merged.engines.map(String) : FREE_CHECK_DEFAULTS.engines,
    cacheTtlDays: Math.max(1, Math.min(60, Number(merged.cacheTtlDays) || FREE_CHECK_DEFAULTS.cacheTtlDays)),
  };
}

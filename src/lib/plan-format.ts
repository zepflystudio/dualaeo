import type { BillingInterval, FeatureKind } from '@/generated/prisma/enums';

/** Pure plan formatting helpers: safe to import from client components (no database). */

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function intervalSuffix(interval: BillingInterval): string {
  if (interval === 'MONTH') return '/month';
  if (interval === 'YEAR') return '/year';
  return ' one-time';
}

type FeatureRow = { key: string; name: string; kind: FeatureKind; unit: string | null };
type GrantRow = { enabled: boolean; limitValue: number | null; textValue: string | null };

/**
 * How a plan feature reads on a pricing card: "25 tracked buyer questions",
 * "Unlimited AI fix drafts per month", "Weekly scan frequency". Null when the
 * plan does not include it.
 */
export function featureLabel(feature: FeatureRow, grant: GrantRow | undefined): string | null {
  if (!grant?.enabled) return null;
  const name = feature.name;
  const perPeriod = feature.unit === 'per month' ? ' per month' : '';

  if (feature.kind === 'LIMIT') {
    if (grant.limitValue === null) return `Unlimited ${lowerFirst(name)}${perPeriod}`;
    if (grant.limitValue <= 0) return null;
    const noun = grant.limitValue === 1 ? singular(name) : name;
    return `${grant.limitValue} ${lowerFirst(noun)}${perPeriod}`;
  }
  if (feature.kind === 'TEXT') {
    return grant.textValue ? `${name}: ${grant.textValue}` : name;
  }
  return grant.textValue ? `${name} (${grant.textValue})` : name;
}

/**
 * "1 locations" reads like a bug. Feature names are stored plural, so a limit
 * of one drops the plural — on the first word, which is the noun that counts
 * ("AI fix drafts (schema, FAQ, llms.txt)" → "AI fix draft (…)").
 */
function singular(name: string): string {
  const match = /^(\S+(?:\s+\S+)*?)(ies|ses|xes|ches|shes|s)(?=\s|$|\()/.exec(name);
  if (!match) return name;
  const [whole, head, tail] = match;
  const one = tail === 'ies' ? `${head}y` : tail === 's' ? head : `${head}${tail.slice(0, -2)}`;
  return one + name.slice(whole.length);
}

/** A plan's button: "Start Pro" says more than "Start now". */
export function planCtaLabel(plan: { name: string; ctaLabel: string }): string {
  return /^start now$/i.test(plan.ctaLabel.trim()) ? `Start ${plan.name}` : plan.ctaLabel;
}

function lowerFirst(value: string): string {
  // Keep acronyms ("AI", "GBP") as they are.
  return /^[A-Z]{2}/.test(value) ? value : value.charAt(0).toLowerCase() + value.slice(1);
}

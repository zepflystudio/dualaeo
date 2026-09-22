import { headers } from 'next/headers';
import { businessFormOptions } from '@/lib/business-options';
import { FreeCheckFormClient } from './free-check-form-client';

/** Loads the industry and country lists (never hardcoded) for the client form. */
export async function FreeCheckForm({
  turnstileSiteKey,
  compact = false,
}: {
  turnstileSiteKey: string | null;
  compact?: boolean;
}) {
  const options = await businessFormOptions(await headers());
  return <FreeCheckFormClient turnstileSiteKey={turnstileSiteKey} compact={compact} {...options} />;
}

/** Short-lived cookie that carries a free-check error and the typed values back to the form. */
export const FREE_CHECK_FLASH = 'free_check_flash';

export type FreeCheckFlash = {
  message: string;
  values: { businessName?: string; website?: string; industry?: string; country?: string; city?: string; email?: string };
};

export function readFlash(raw: string | undefined): FreeCheckFlash | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FreeCheckFlash;
    return typeof parsed.message === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

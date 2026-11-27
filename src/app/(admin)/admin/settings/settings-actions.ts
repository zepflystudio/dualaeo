'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { getSetting, setSetting } from '@/lib/settings';
import { updateSiteSettings } from '@/lib/site-settings';
import { generateKey, stageKeyRotation } from '@/lib/security/rotate';
import { decryptSecret, encryptSecret, generateSecret, otpauthUrl, signMfa, verifyCode, MFA_COOKIE } from '@/lib/security/totp';
import { requireRole } from '@/lib/session';

export type ActionResult = { ok: boolean; message: string; data?: unknown };

const siteSchema = z.object({
  brandName: z.string().trim().min(1).max(60),
  primaryDomain: z.string().trim().min(3).max(120),
  logoUrl: z.string().trim().max(400).optional(),
  legalEntity: z.string().trim().max(160).default(''),
  address: z.string().trim().max(300).default(''),
  taxId: z.string().trim().max(60).default(''),
  invoiceNote: z.string().trim().max(500).default(''),
  supportEmail: z.email(),
  bookingUrl: z.string().trim().max(300).default(''),
  governingLaw: z.string().trim().max(200).default(''),
  timezone: z.string().trim().max(60).default('UTC'),
  launchDate: z.string().trim().optional(),
  defaultAuthorId: z.string().trim().optional(),
  freeCheck: z.boolean().default(true),
  stripe: z.boolean().default(false),
  autopilot: z.boolean().default(true),
});

export async function saveSiteSettingsAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = siteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { freeCheck, stripe, autopilot, launchDate, defaultAuthorId, logoUrl, ...rest } = parsed.data;
  const existing = await prisma.siteSetting.findUnique({ where: { id: 'default' } });
  const flags = (existing?.flags ?? {}) as Record<string, unknown>;

  await updateSiteSettings({
    ...rest,
    logoUrl: logoUrl || null,
    launchDate: launchDate ? new Date(launchDate) : null,
    defaultAuthorId: defaultAuthorId || null,
    flags: { ...flags, freeCheck, stripe, autopilot, tools: (flags.tools as Record<string, boolean>) ?? {} } as never,
  });

  await writeAuditLog({ actorId: admin.id, action: 'settings.site', entity: 'setting', entityId: 'default' });
  revalidatePath('/admin/settings');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Saved.' };
}

export async function saveToolFlagsAction(input: unknown): Promise<ActionResult> {
  await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ tools: z.record(z.string(), z.boolean()) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid flags.' };

  const existing = await prisma.siteSetting.findUnique({ where: { id: 'default' } });
  const flags = (existing?.flags ?? {}) as Record<string, unknown>;
  await updateSiteSettings({ flags: { ...flags, tools: parsed.data.tools } as never });
  revalidatePath('/admin/settings');
  return { ok: true, message: 'Saved.' };
}

// ───────────────────────────── security ─────────────────────────────

export async function saveSecuritySettingsAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z
    .object({ enforce2fa: z.boolean().default(false), ipAllowList: z.string().trim().max(2000).default('') })
    .safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid settings.' };

  const list = parsed.data.ipAllowList
    .split(/[\s,]+/)
    .map((value) => value.trim())
    .filter(Boolean);

  await setSetting('security', { enforce2fa: parsed.data.enforce2fa, ipAllowList: list });
  await writeAuditLog({ actorId: admin.id, action: 'security.settings', entity: 'setting', entityId: 'security', diff: { enforce2fa: parsed.data.enforce2fa, ips: list.length } });
  revalidatePath('/admin/security');
  return { ok: true, message: 'Saved.' };
}

/** Step 1 of enrolment: create a secret and show the otpauth URL. */
export async function startTotpAction(): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN', 'TEAM']);
  const secret = generateSecret();
  await prisma.user.update({ where: { id: admin.id }, data: { totpSecret: encryptSecret(secret), totpEnabledAt: null } });
  const site = await prisma.siteSetting.findUnique({ where: { id: 'default' } });
  return {
    ok: true,
    message: 'Scan this in your authenticator app, then enter a code.',
    data: { secret, url: otpauthUrl({ secret, email: admin.email, issuer: site?.brandName ?? 'BrandStudio360' }) },
  };
}

export async function confirmTotpAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN', 'TEAM']);
  const parsed = z.object({ code: z.string().trim().min(6).max(10) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Enter the six-digit code.' };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: admin.id }, select: { totpSecret: true } });
  if (!user.totpSecret) return { ok: false, message: 'Start the setup again.' };
  if (!verifyCode(decryptSecret(user.totpSecret), parsed.data.code)) return { ok: false, message: 'That code did not match.' };

  await prisma.user.update({ where: { id: admin.id }, data: { totpEnabledAt: new Date() } });
  await markMfaPassed();
  await writeAuditLog({ actorId: admin.id, action: 'security.totp.enabled', entity: 'user', entityId: admin.id });
  revalidatePath('/admin/security');
  return { ok: true, message: 'Two-factor authentication is on.' };
}

export async function verifyTotpAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN', 'TEAM']);
  const parsed = z.object({ code: z.string().trim().min(6).max(10) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Enter the six-digit code.' };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: admin.id }, select: { totpSecret: true } });
  if (!user.totpSecret || !verifyCode(decryptSecret(user.totpSecret), parsed.data.code)) {
    return { ok: false, message: 'That code did not match.' };
  }
  await markMfaPassed();
  return { ok: true, message: 'Verified.' };
}

/** Marks this browser session as having passed 2FA. */
async function markMfaPassed(): Promise<void> {
  const { cookies } = await import('next/headers');
  const store = await cookies();
  const token =
    store.get('aeo.session_token')?.value ?? store.get('__Secure-aeo.session_token')?.value ?? '';
  store.set(MFA_COOKIE, signMfa(token), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60,
  });
}

export async function disableTotpAction(): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const security = await getSetting<{ enforce2fa?: boolean }>('security', {});
  if (security.enforce2fa) return { ok: false, message: 'Turn off the enforcement setting first.' };

  await prisma.user.update({ where: { id: admin.id }, data: { totpSecret: null, totpEnabledAt: null } });
  await writeAuditLog({ actorId: admin.id, action: 'security.totp.disabled', entity: 'user', entityId: admin.id });
  revalidatePath('/admin/security');
  return { ok: true, message: 'Two-factor authentication is off for your account.' };
}

export async function revokeSessionAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ sessionId: z.string().min(1) }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid session.' };

  await prisma.session.delete({ where: { id: parsed.data.sessionId } }).catch(() => undefined);
  await writeAuditLog({ actorId: admin.id, action: 'security.session.revoke', entity: 'session', entityId: parsed.data.sessionId });
  revalidatePath('/admin/security');
  return { ok: true, message: 'Session revoked.' };
}

export async function rotateKeyAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = z.object({ newKey: z.string().trim().optional() }).safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid key.' };

  const key = parsed.data.newKey?.trim() || generateKey();
  try {
    const result = await stageKeyRotation(key);
    await writeAuditLog({ actorId: admin.id, action: 'security.key.stage', entity: 'credential', entityId: '', diff: { rotated: result.rotated, failed: result.failed } });
    revalidatePath('/admin/security');
    return {
      ok: true,
      message: `Staged ${result.rotated} credentials${result.failed.length ? `, failed: ${result.failed.join(', ')}` : ''}. Set ENCRYPTION_KEY to the new key and redeploy.`,
      data: { key, fingerprint: result.fingerprint },
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : 'Rotation failed.' };
  }
}

const brandingSchema = z.object({
  logo: z.string().trim().max(300),
  logoMark: z.string().trim().max(300),
  hero: z.string().trim().max(300),
  report: z.string().trim().max(300),
  ogImage: z.string().trim().max(300),
});

/** Every image on the marketing site is a path you can swap here. */
export async function saveBrandingAction(input: unknown): Promise<ActionResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = brandingSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };

  const { BRANDING_DEFAULTS } = await import('@/lib/site-settings');
  await updateSiteSettings({
    branding: {
      logo: parsed.data.logo || BRANDING_DEFAULTS.logo,
      logoMark: parsed.data.logoMark || BRANDING_DEFAULTS.logoMark,
      hero: parsed.data.hero || BRANDING_DEFAULTS.hero,
      report: parsed.data.report || BRANDING_DEFAULTS.report,
      ogImage: parsed.data.ogImage,
    },
  });

  await writeAuditLog({ actorId: admin.id, action: 'settings.branding', entity: 'setting', entityId: 'default' });
  revalidatePath('/admin/settings');
  revalidatePath('/', 'layout');
  return { ok: true, message: 'Branding saved.' };
}

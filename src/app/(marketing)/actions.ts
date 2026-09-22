'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import { requestIp } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { startFreeCheck } from '@/lib/free-check/start';
import { normalizeDomain } from '@/lib/free-check/limits';
import { guardByIp, guardByKey } from '@/lib/guard';
import { verifyTurnstile } from '@/lib/turnstile';
import { sendTemplate } from '@/lib/email';
import { appUrl } from '@/lib/env';
import { FREE_CHECK_FLASH } from '@/lib/free-check/flash';
import { requestAttribution } from '@/lib/analytics/attribution';
import { trackEvent } from '@/lib/analytics/events';

export type FreeCheckActionResult =
  | { ok: true; leadId: string; status: 'started' | 'existing' | 'waitlisted'; message?: string }
  | { ok: false; message: string; field?: string };

const websiteSchema = z
  .string()
  .trim()
  .min(4, 'Enter your website address.')
  .max(200)
  .refine((value) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalizeDomain(value)), {
    message: 'That does not look like a website address.',
  });

const freeCheckSchema = z.object({
  businessName: z.string().trim().max(120).optional(),
  website: websiteSchema,
  industry: z.string().trim().min(2, 'Pick your industry.').max(80),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, 'Pick your country.'),
  city: z.string().trim().min(2, 'Enter your city.').max(80).optional(),
  // Results come without an email (spec 12.1); it is asked for at the unlock.
  email: z.union([z.email('Enter a valid email address.'), z.literal('')]).optional(),
  phone: z.string().trim().max(40).optional(),
  turnstileToken: z.string().optional(),
  utm: z.record(z.string(), z.string()).optional(),
});

export async function startFreeCheckAction(input: unknown): Promise<FreeCheckActionResult> {
  const parsed = freeCheckSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, message: issue?.message ?? 'Check the form.', field: String(issue?.path[0] ?? '') };
  }

  const throttle = await guardByIp({ bucket: 'action:free-check', limit: 10, windowSeconds: 3600 });
  if (!throttle.ok) return { ok: false, message: throttle.message };

  const ip = await requestIp();

  const bot = await verifyTurnstile(parsed.data.turnstileToken, ip);
  if (!bot.ok) return { ok: false, message: bot.reason ?? 'Bot check failed.' };

  const result = await startFreeCheck({
    businessName: parsed.data.businessName,
    website: parsed.data.website,
    industrySlug: parsed.data.industry,
    country: parsed.data.country.toUpperCase(),
    city: parsed.data.city,
    email: parsed.data.email,
    phone: parsed.data.phone,
    ip,
    utm: parsed.data.utm,
  });

  if (result.status === 'rejected') {
    return { ok: false, message: result.message };
  }
  return {
    ok: true,
    leadId: result.leadId,
    status: result.status,
    message: 'message' in result ? result.message : undefined,
  };
}

const unlockSchema = z.object({ leadId: z.string().min(1), email: z.email('Enter a valid email address.').optional() });

/**
 * Email gate: sends the magic link that unlocks the full report. The link goes
 * to the address the visitor already gave us, so there is nothing to type.
 */
export async function requestUnlockAction(input: unknown): Promise<FreeCheckActionResult> {
  const parsed = unlockSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const throttle = await guardByKey({
    bucket: 'action:unlock',
    key: parsed.data.leadId,
    limit: 5,
    windowSeconds: 3600,
    message: 'We have sent several links already. Check your inbox and spam folder.',
  });
  if (!throttle.ok) return { ok: false, message: throttle.message };

  let lead = await prisma.lead.findUnique({ where: { id: parsed.data.leadId } });
  if (!lead) return { ok: false, message: 'We could not find that report.' };

  // The report ran without an email; this is where we ask for it.
  const given = parsed.data.email?.toLowerCase().trim();
  if (given && given !== lead.email) {
    lead = await prisma.lead.update({ where: { id: lead.id }, data: { email: given } });
  }
  if (!lead.email) return { ok: false, message: 'Enter the email to send the plan to.' };

  const { getAuth } = await import('@/lib/auth');
  const auth = await getAuth();

  try {
    await auth.api.signInMagicLink({
      headers: await headers(),
      body: { email: lead.email, callbackURL: `/check/${lead.id}?unlocked=1` },
    });
  } catch {
    // Fall back to the report email so the visitor is never stuck.
    const score = await prisma.scanRun
      .findFirst({ where: { leadId: lead.id, kind: 'FREE' }, orderBy: { createdAt: 'desc' } })
      .then((run) => run?.score ?? 0);

    await sendTemplate({
      to: lead.email,
      template: 'free-check-report',
      payload: {
        businessName: lead.businessName,
        domain: lead.domain,
        score,
        reportUrl: `${appUrl()}/check/${lead.id}`,
      },
    });
  }

  await trackEvent('email_unlock', {});
  return { ok: true, leadId: lead.id, status: 'started', message: `Link sent to ${lead.email}.` };
}

const contactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email('Enter a valid email address.'),
  company: z.string().trim().max(120).optional(),
  message: z.string().trim().min(10, 'Tell us a little more.').max(4000),
});

export async function submitContactAction(input: unknown): Promise<FreeCheckActionResult> {
  const throttle = await guardByIp({ bucket: 'action:contact', limit: 5, windowSeconds: 3600 });
  if (!throttle.ok) return { ok: false, message: throttle.message };

  const parsed = contactSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? 'Check the form.' };
  }

  const admin = await prisma.user.findFirst({
    where: { role: 'SUPER_ADMIN' },
    select: { email: true },
  });

  if (admin) {
    await sendTemplate({
      to: admin.email,
      template: 'admin-alert',
      payload: {
        title: `Contact form: ${parsed.data.name}`,
        detail: `${parsed.data.email}${parsed.data.company ? ` · ${parsed.data.company}` : ''}

${parsed.data.message}`,
        adminUrl: `${appUrl()}/admin/leads`,
      },
    });
  }

  return { ok: true, leadId: '', status: 'started', message: 'Thanks — we reply within one business day.' };
}



/** UTM parameters from the page the form was submitted on (no client JS needed). */
async function utmFromReferer(): Promise<Record<string, string>> {
  const referer = (await headers()).get('referer');
  if (!referer) return {};
  try {
    const url = new URL(referer);
    const utm: Record<string, string> = {};
    for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content']) {
      const value = url.searchParams.get(key);
      if (value) utm[key] = value.slice(0, 120);
    }
    utm.landing = url.pathname.slice(0, 200);
    return utm;
  } catch {
    return {};
  }
}

/**
 * Form action for the inline checker, so it works without JavaScript: on
 * success it redirects to the report; on a problem it flashes the message and
 * the typed values back to the page the visitor came from.
 */
export async function submitFreeCheckForm(formData: FormData): Promise<void> {
  const { cookies } = await import('next/headers');
  const { redirect } = await import('next/navigation');
  const returnTo = String(formData.get('returnTo') ?? '/ai-visibility-checker');
  const safeReturn = /^\/(?!\/)[^\s]*$/.test(returnTo) ? returnTo : '/ai-visibility-checker';

  const values = {
    businessName: String(formData.get('businessName') ?? ''),
    website: String(formData.get('website') ?? ''),
    industry: String(formData.get('industry') ?? ''),
    country: String(formData.get('country') ?? ''),
    city: String(formData.get('city') ?? '') || undefined,
    email: String(formData.get('email') ?? ''),
    turnstileToken: String(formData.get('cf-turnstile-response') ?? '') || undefined,
    // First touch (cookie) wins; this page's own UTM fills any gaps.
    utm: { ...(await utmFromReferer()), ...(await requestAttribution()) },
  };

  // Step 1 only collects the website: remember it and come back with step 2,
  // which needs no JavaScript to appear.
  if (String(formData.get('step') ?? '2') === '1') {
    const store = await cookies();
    const website = values.website.trim();
    const looksLikeSite = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalizeDomain(website));
    store.set(
      FREE_CHECK_FLASH,
      JSON.stringify({
        message: looksLikeSite ? '' : 'That does not look like a website address.',
        values: { website: looksLikeSite ? website : '' },
      }),
      { path: '/', maxAge: 600, httpOnly: true, sameSite: 'lax' },
    );
    redirect(`${safeReturn}#free-check`);
  }

  const result = await startFreeCheckAction(values);
  if (result.ok) {
    await trackEvent('free_check_start', { industry: values.industry, country: values.country });
    redirect(`/check/${result.leadId}`);
  }

  const store = await cookies();
  store.set(FREE_CHECK_FLASH, JSON.stringify({ message: result.message, values: { ...values, turnstileToken: undefined, utm: undefined } }), {
    path: '/',
    maxAge: 60,
    httpOnly: true,
    sameSite: 'lax',
  });
  redirect(`${safeReturn}#free-check`);
}

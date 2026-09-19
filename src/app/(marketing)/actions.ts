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
import { CATEGORIES, US_STATES } from '@/content/marketing';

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
  businessName: z.string().trim().min(2, 'Enter your business name.').max(120),
  website: websiteSchema,
  city: z.string().trim().min(2, 'Enter your city.').max(80),
  state: z.enum(US_STATES as [string, ...string[]], { message: 'Pick your state.' }),
  category: z.enum(CATEGORIES as [string, ...string[]], { message: 'Pick your trade.' }),
  email: z.email('Enter a valid email address.'),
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
    city: parsed.data.city,
    state: parsed.data.state,
    category: parsed.data.category,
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

const unlockSchema = z.object({ leadId: z.string().min(1) });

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

  const lead = await prisma.lead.findUnique({ where: { id: parsed.data.leadId } });
  if (!lead) return { ok: false, message: 'We could not find that report.' };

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

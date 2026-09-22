'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { normalizeDomain } from '@/lib/free-check/limits';
import { getAuth } from '@/lib/auth';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

/** The wizard writes to one workspace at a time and always re-checks access. */
async function ownWorkspace(workspaceId: string) {
  const user = await requireUser();
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
  return { user, workspace };
}

const businessSchema = z.object({
  workspaceId: z.string().min(1),
  businessName: z.string().trim().min(2, 'Enter your business name.').max(120),
  website: z
    .string()
    .trim()
    .min(4)
    .max(200)
    .refine((value) => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalizeDomain(value)), {
      message: 'That does not look like a website address.',
    }),
});

export async function saveBusinessAction(formData: FormData): Promise<void> {
  const parsed = businessSchema.safeParse({
    workspaceId: formData.get('workspaceId'),
    businessName: formData.get('businessName'),
    website: formData.get('website'),
  });
  if (!parsed.success) {
    redirect(`/app/onboarding?step=1&error=${encodeURIComponent(parsed.error.issues[0]?.message ?? 'Check the form.')}`);
  }

  const { workspace } = await ownWorkspace(parsed.data.workspaceId);
  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      name: parsed.data.businessName,
      domain: normalizeDomain(parsed.data.website),
      brandNames: workspace.brandNames.length > 0 ? workspace.brandNames : [parsed.data.businessName],
    },
  });
  redirect('/app/onboarding?step=2');
}

const placeSchema = z.object({
  workspaceId: z.string().min(1),
  industry: z.string().trim().min(1, 'Pick your industry.').max(80),
  country: z.string().trim().regex(/^[A-Za-z]{2}$/, 'Pick your country.'),
  city: z.string().trim().max(80).optional(),
});

export async function savePlaceAction(formData: FormData): Promise<void> {
  const parsed = placeSchema.safeParse({
    workspaceId: formData.get('workspaceId'),
    industry: formData.get('industry'),
    country: formData.get('country'),
    city: formData.get('city') || undefined,
  });
  if (!parsed.success) {
    redirect(`/app/onboarding?step=2&error=${encodeURIComponent(parsed.error.issues[0]?.message ?? 'Check the form.')}`);
  }

  const { workspace } = await ownWorkspace(parsed.data.workspaceId);
  const industry = await prisma.industry.findUnique({ where: { slug: parsed.data.industry } });
  // A city only means something for a business people visit.
  const isLocal = Boolean(industry?.isLocal);
  if (isLocal && !parsed.data.city) {
    redirect('/app/onboarding?step=2&error=' + encodeURIComponent('Enter the city you serve.'));
  }

  await prisma.workspace.update({
    where: { id: workspace.id },
    data: {
      industryId: industry?.id ?? null,
      country: parsed.data.country.toUpperCase(),
      isLocalBusiness: isLocal,
      city: isLocal ? (parsed.data.city ?? null) : null,
    },
  });
  redirect('/app/onboarding?step=3');
}

const competitorsSchema = z.object({
  workspaceId: z.string().min(1),
  names: z.array(z.string().trim().max(120)).max(3),
});

export async function saveCompetitorsAction(formData: FormData): Promise<void> {
  const parsed = competitorsSchema.safeParse({
    workspaceId: formData.get('workspaceId'),
    names: [formData.get('competitor1'), formData.get('competitor2'), formData.get('competitor3')].map((value) =>
      typeof value === 'string' ? value : '',
    ),
  });
  if (!parsed.success) redirect('/app/onboarding?step=3');

  const { workspace } = await ownWorkspace(parsed.data.workspaceId);
  for (const name of parsed.data.names.filter((value) => value.length > 1)) {
    await prisma.competitor.upsert({
      where: { workspaceId_name: { workspaceId: workspace.id, name } },
      create: { workspaceId: workspace.id, name },
      update: {},
    });
  }
  redirect('/app/onboarding?step=4');
}

const passwordSchema = z.object({
  workspaceId: z.string().min(1),
  password: z.string().min(8, 'Use at least 8 characters.').max(200),
});

/**
 * Optional: a password means the buyer can sign in without waiting for an email.
 * Better Auth owns the hashing and the account row.
 */
export async function setPasswordAction(formData: FormData): Promise<void> {
  const parsed = passwordSchema.safeParse({
    workspaceId: formData.get('workspaceId'),
    password: formData.get('password'),
  });
  if (!parsed.success) {
    redirect(`/app/onboarding?step=4&error=${encodeURIComponent(parsed.error.issues[0]?.message ?? 'Check the form.')}`);
  }

  const { user } = await ownWorkspace(parsed.data.workspaceId);
  let notice = 'Password saved. You can sign in with it from now on.';
  try {
    const auth = await getAuth();
    await auth.api.setPassword({
      body: { newPassword: parsed.data.password },
      headers: await (await import('next/headers')).headers(),
    });
    await writeAuditLog({ actorId: user.id, action: 'auth.password_set', entity: 'User', entityId: user.id });
  } catch {
    notice = 'Could not save the password. You can still sign in with an email link.';
  }
  redirect(`/app/onboarding?step=4&notice=${encodeURIComponent(notice)}`);
}

const finishSchema = z.object({ workspaceId: z.string().min(1) });

/** Last step: queue the first scan and send them to the dashboard to watch it. */
export async function finishOnboardingAction(formData: FormData): Promise<void> {
  const parsed = finishSchema.safeParse({ workspaceId: formData.get('workspaceId') });
  if (!parsed.success) redirect('/app');

  const { user, workspace } = await ownWorkspace(parsed.data.workspaceId);

  // The scan job owns the ScanRun row, so the dashboard reads the run's status
  // rather than a second copy of it here.
  await enqueue(QUEUES.weeklyScan, { workspaceId: workspace.id }, { singletonKey: `onboarding:${workspace.id}` });
  await writeAuditLog({
    actorId: user.id,
    action: 'workspace.onboarded',
    entity: 'Workspace',
    entityId: workspace.id,
  });

  redirect(`/app/${workspace.id}?notice=${encodeURIComponent('Your first scan is running.')}`);
}

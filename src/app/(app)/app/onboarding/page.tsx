import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { AccountFrame } from '@/components/layout/account-frame';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { businessFormOptions } from '@/lib/business-options';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { listAccessibleWorkspaces } from '@/lib/workspace';
import { templatesFor, renderTemplates } from '@/lib/scan/prompts';
import {
  finishOnboardingAction,
  saveBusinessAction,
  saveCompetitorsAction,
  savePlaceAction,
  setPasswordAction,
} from './actions';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your workspace', robots: { index: false, follow: false } };

const STEPS = ['Your business', 'Where you work', 'Competitors', 'Your questions'] as const;

function StepBar({ current }: { current: number }) {
  return (
    <ol className="mb-8 flex flex-wrap gap-2" aria-label="Setup progress">
      {STEPS.map((label, index) => {
        const step = index + 1;
        const state = step === current ? 'current' : step < current ? 'done' : 'todo';
        return (
          <li
            key={label}
            aria-current={state === 'current' ? 'step' : undefined}
            className={
              state === 'current'
                ? 'bg-primary text-primary-foreground rounded-full px-3 py-1 text-sm font-medium'
                : state === 'done'
                  ? 'bg-muted text-foreground rounded-full px-3 py-1 text-sm'
                  : 'text-muted-foreground rounded-full border px-3 py-1 text-sm'
            }
          >
            {step}. {label}
          </li>
        );
      })}
    </ol>
  );
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; error?: string; notice?: string }>;
}) {
  const user = await requireUser();
  const { step: rawStep, error, notice } = await searchParams;
  const workspaces = await listAccessibleWorkspaces({ id: user.id, role: user.role });
  const workspace = workspaces[0] ?? null;

  // Nothing to set up until the payment has created a workspace.
  if (!workspace) {
    return (
      <AccountFrame>
        <PageHeader title="Activating your account…" description="This takes a few seconds after a payment." />
        <meta httpEquiv="refresh" content="4" />
        <Card>
          <CardContent className="pt-6">
            <p className="text-muted-foreground text-sm">
              We are confirming your payment with the payment provider. This page updates by itself —
              you do not need to do anything.
            </p>
          </CardContent>
        </Card>
      </AccountFrame>
    );
  }

  const step = Math.min(4, Math.max(1, Number(rawStep ?? '1') || 1));
  const [{ industries, countries }, competitors, full] = await Promise.all([
    businessFormOptions(await headers()),
    prisma.competitor.findMany({ where: { workspaceId: workspace.id }, orderBy: { createdAt: 'asc' }, take: 3 }),
    prisma.workspace.findUniqueOrThrow({
      where: { id: workspace.id },
      include: { industry: true },
    }),
  ]);

  if (step === 4 && !full.industryId) redirect('/app/onboarding?step=2');

  const questions = renderTemplates(templatesFor(full.industry), {
    industry: full.industry?.name?.toLowerCase() ?? 'business',
    city: full.city,
    country: full.country,
    region: full.region,
    language: full.language ?? 'en',
    isLocal: full.isLocalBusiness,
  }).slice(0, 5);

  return (
    <AccountFrame>
      <PageHeader
        title="Set your workspace up"
        description="Four short steps. This is what your scans are measured against."
      />
      <StepBar current={step} />

      {error ? (
        <p role="alert" className="border-destructive/40 bg-destructive/10 mb-6 rounded-lg border p-3 text-sm">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="bg-muted mb-6 rounded-lg border p-3 text-sm">{notice}</p>
      ) : null}

      {step === 1 ? (
        <Card>
          <CardHeader>
            <CardTitle>Your business</CardTitle>
            <CardDescription>The name AI assistants should be recommending, and your site.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={saveBusinessAction} className="space-y-4" data-testid="onboarding-step-1">
              <input type="hidden" name="workspaceId" value={workspace.id} />
              <div>
                <Label htmlFor="businessName" className="mb-2">
                  Business name
                </Label>
                <Input id="businessName" name="businessName" required defaultValue={full.name} />
              </div>
              <div>
                <Label htmlFor="website" className="mb-2">
                  Website
                </Label>
                <Input id="website" name="website" required defaultValue={full.domain} />
              </div>
              <Button type="submit">Continue</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {step === 2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Where you work</CardTitle>
            <CardDescription>This decides which questions we put to the AI engines.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={savePlaceAction} className="space-y-4" data-testid="onboarding-step-2">
              <input type="hidden" name="workspaceId" value={workspace.id} />
              <div>
                <Label htmlFor="industry" className="mb-2">
                  Industry
                </Label>
                <NativeSelect id="industry" name="industry" defaultValue={full.industry?.slug ?? industries[0]?.slug}>
                  {industries.map((industry) => (
                    <option key={industry.slug} value={industry.slug}>
                      {industry.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="country" className="mb-2">
                  Country
                </Label>
                <NativeSelect id="country" name="country" defaultValue={full.country}>
                  {countries.map((country) => (
                    <option key={country.code} value={country.code}>
                      {country.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="city" className="mb-2">
                  City
                </Label>
                <Input id="city" name="city" defaultValue={full.city ?? ''} />
                <p className="text-muted-foreground mt-2 text-xs">
                  Only needed for a business customers visit or travel to.
                </p>
              </div>
              <Button type="submit">Continue</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {step === 3 ? (
        <Card>
          <CardHeader>
            <CardTitle>Competitors</CardTitle>
            <CardDescription>Up to three. We watch whether they get named instead of you.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={saveCompetitorsAction} className="space-y-4" data-testid="onboarding-step-3">
              <input type="hidden" name="workspaceId" value={workspace.id} />
              {[0, 1, 2].map((index) => (
                <div key={index}>
                  <Label htmlFor={`competitor${index + 1}`} className="mb-2">
                    Competitor {index + 1}
                  </Label>
                  <Input
                    id={`competitor${index + 1}`}
                    name={`competitor${index + 1}`}
                    defaultValue={competitors[index]?.name ?? ''}
                  />
                </div>
              ))}
              <Button type="submit">Continue</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {step === 4 ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>The questions we track</CardTitle>
              <CardDescription>
                Real buyer questions for {full.industry?.name?.toLowerCase() ?? 'your trade'}
                {full.city ? ` in ${full.city}` : ''}. You can change these later.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <ul className="space-y-2 text-sm" data-testid="onboarding-questions">
                {questions.map((question) => (
                  <li key={question} className="rounded-lg border p-3">
                    {question}
                  </li>
                ))}
              </ul>
              <form action={finishOnboardingAction} data-testid="onboarding-finish">
                <input type="hidden" name="workspaceId" value={workspace.id} />
                <Button type="submit" size="lg">
                  Start my first scan
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Set a password (optional)</CardTitle>
              <CardDescription>
                So you can sign in without waiting for an email link. Skip it if you prefer links.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={setPasswordAction} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="workspaceId" value={workspace.id} />
                <div className="min-w-56 flex-1">
                  <Label htmlFor="password" className="mb-2">
                    New password
                  </Label>
                  <Input id="password" name="password" type="password" minLength={8} autoComplete="new-password" />
                </div>
                <Button type="submit" variant="outline">
                  Save password
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </AccountFrame>
  );
}

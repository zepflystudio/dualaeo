import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EngineBar, ScoreDial } from '@/components/marketing/pieces';
import { Section } from '@/components/marketing/site-chrome';
import { BRAND } from '@/content/marketing';
import { prisma } from '@/lib/db';
import { buildFreeCheckReport } from '@/lib/free-check/report';
import { countryLabel, locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';

async function loadProfile(slug: string) {
  return prisma.publicProfile.findUnique({
    where: { slug },
    include: {
      lead: {
        select: {
          id: true,
          businessName: true,
          domain: true,
          city: true,
          region: true,
          country: true,
          industry: { select: { name: true } },
        },
      },
      workspace: {
        select: {
          name: true,
          domain: true,
          city: true,
          region: true,
          country: true,
          industry: { select: { name: true } },
        },
      },
    },
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const profile = await loadProfile(slug);
  if (!profile) return { title: 'Profile not found', robots: { index: false } };

  const name = profile.lead?.businessName ?? profile.workspace?.name ?? 'Business';
  const city = profile.lead?.city ?? profile.workspace?.city ?? null;

  return {
    title: `${name} — AI visibility profile`,
    description: `How often AI assistants recommend ${name}${city ? ` in ${city}` : ''}.`,
    // Never indexable unless the owner opted in.
    robots: profile.indexable ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const profile = await loadProfile(slug);
  if (!profile) notFound();

  const name = profile.lead?.businessName ?? profile.workspace?.name ?? 'This business';
  const domain = profile.lead?.domain ?? profile.workspace?.domain ?? '';
  const owner = profile.lead ?? profile.workspace;
  const location = owner ? locationLine(owner) : '';
  const place = owner?.city ?? (owner ? countryLabel(owner.country) : '');
  const industry = owner?.industry?.name ?? '';

  const report = profile.lead ? await buildFreeCheckReport(profile.lead.id) : null;
  const score = report?.score ?? profile.score;

  return (
    <Section>
      <div className="mx-auto max-w-3xl space-y-8">
        <header>
          <Badge variant="secondary" className="mb-3">
            AI visibility profile
          </Badge>
          <h1 className="balance text-3xl font-semibold tracking-tight sm:text-4xl">{name}</h1>
          <p className="text-muted-foreground mt-2">
            {[domain, location, industry].filter(Boolean).join(' · ')}
          </p>
          {!profile.indexable ? (
            <p className="text-muted-foreground mt-3 text-sm">
              This profile is private and not indexed by search engines.
            </p>
          ) : null}
        </header>

        <Card>
          <CardContent className="grid items-center gap-8 pt-6 sm:grid-cols-[auto_1fr]">
            <ScoreDial score={score} label={report?.band.label ?? 'Visibility score'} />
            <div className="space-y-2">
              {report && report.engines.length > 0 ? (
                report.engines.map((engine) => (
                  <EngineBar key={engine.engineKey} name={engine.displayName} score={engine.score} />
                ))
              ) : (
                <p className="text-muted-foreground text-sm">
                  No engine breakdown has been published for this profile.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {report && report.competitors.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Also recommended in {place}</CardTitle>
              <CardDescription>Businesses named alongside or instead of {name}.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {report.competitors.map((competitor) => (
                <Badge key={competitor.name} variant="outline">
                  {competitor.name}
                </Badge>
              ))}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Is this your business?</CardTitle>
            <CardDescription>
              Run your own check to see the questions behind this score and what to fix.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button render={<Link href="/ai-visibility-checker" />}>Run a free check</Button>
            <Button render={<Link href="/contact" />} variant="outline">
              Ask us to remove this profile
            </Button>
          </CardContent>
        </Card>

        <p className="text-muted-foreground text-xs leading-relaxed">{BRAND.disclaimer}</p>
      </div>
    </Section>
  );
}

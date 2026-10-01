import Link from 'next/link';
import { Check, Lock, X } from 'lucide-react';
import { AuthDialog } from '@/components/auth/auth-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EngineBar, ScoreDial } from '@/components/marketing/pieces';
import type { FreeCheckReport, LockedPlanItem } from '@/lib/free-check/report';

const SEVERITY_TONE: Record<string, string> = {
  high: 'text-destructive',
  medium: 'text-foreground',
  low: 'text-muted-foreground',
};

export function CheckReport({
  report,
  plan,
  leadId,
  googleEnabled = false,
}: {
  report: FreeCheckReport;
  plan: LockedPlanItem[];
  leadId: string;
  /** Google sign-in shows in the account dialog only when it is configured. */
  googleEnabled?: boolean;
}) {
  const won = report.prompts.filter((prompt) => prompt.won);
  const lost = report.prompts.filter((prompt) => !prompt.won);

  return (
    <div className="mx-auto max-w-4xl space-y-10">
      <header>
        <p className="text-primary text-sm font-medium tracking-wide uppercase">
          AI visibility check
        </p>
        <h1 className="balance mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          {report.businessName}
        </h1>
        <p className="text-muted-foreground mt-2">
          {[report.domain, report.location, report.industry].filter(Boolean).join(' · ')}
        </p>
        {report.status === 'PARTIAL' ? (
          <p className="text-muted-foreground mt-3 text-sm">
            Some engines did not answer in time, so this score is based on the results we did get.
          </p>
        ) : null}
      </header>

      <Card>
        <CardContent className="grid items-center gap-8 pt-6 md:grid-cols-[auto_1fr]">
          <ScoreDial score={report.score} label={report.band.label} />
          <div className="space-y-2">
            <h2 className="font-medium">How each assistant answered</h2>
            {report.engines.map((engine) => (
              <EngineBar key={engine.engineKey} name={engine.displayName} score={engine.score} />
            ))}
            <p className="text-muted-foreground pt-2 text-sm">
              You were named in {won.length} of {report.prompts.length} buyer questions.
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Questions you win</CardTitle>
            <CardDescription>Where an assistant already names you.</CardDescription>
          </CardHeader>
          <CardContent>
            {won.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                None yet — which is exactly what the fix list is for.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {won.map((prompt) => (
                  <li key={prompt.prompt} className="flex gap-2">
                    <Check className="text-primary mt-0.5 size-4 shrink-0" />
                    <span>
                      {prompt.prompt}
                      {prompt.bestPosition ? (
                        <span className="text-muted-foreground"> · #{prompt.bestPosition}</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Questions you lose</CardTitle>
            <CardDescription>Someone else gets the call.</CardDescription>
          </CardHeader>
          <CardContent>
            {lost.length === 0 ? (
              <p className="text-muted-foreground text-sm">None — unusual and worth protecting.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {lost.map((prompt) => (
                  <li key={prompt.prompt} className="flex gap-2">
                    <X className="text-destructive mt-0.5 size-4 shrink-0" />
                    <span>{prompt.prompt}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </section>

      {report.competitors.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recommended instead of you</CardTitle>
            <CardDescription>Named across the answers we collected.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {report.competitors.map((competitor) => (
              <Badge key={competitor.name} variant="outline">
                {competitor.name} · {competitor.mentions}×
              </Badge>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {report.quote ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">What {report.quote.engine} actually said</CardTitle>
            <CardDescription>“{report.quote.prompt}”</CardDescription>
          </CardHeader>
          <CardContent>
            <blockquote className="border-primary text-muted-foreground border-l-2 pl-4 leading-relaxed whitespace-pre-line italic">
              {report.quote.text}
            </blockquote>
          </CardContent>
        </Card>
      ) : null}

      {report.audit ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">AI readiness score</CardTitle>
                <CardDescription>
                  What assistants can and cannot read on {report.domain}. This is separate from
                  your AI visibility score: it measures your site, not what the assistants answer.
                </CardDescription>
              </div>
              <Badge variant={report.audit.score >= 70 ? 'default' : 'secondary'}>
                {report.audit.score}/100
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 text-sm">
              <div>
                <p className="text-muted-foreground">AI crawlers</p>
                <p className="font-medium">
                  {report.audit.robotsBlocks.length === 0
                    ? 'Allowed'
                    : `${report.audit.robotsBlocks.length} blocked`}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Schema found</p>
                <p className="font-medium">
                  {report.audit.schemaFound.length > 0
                    ? report.audit.schemaFound.join(', ')
                    : 'None'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">llms.txt</p>
                <p className="font-medium">{report.audit.llmsTxt ? 'Present' : 'Missing'}</p>
              </div>
            </div>

            <ul className="space-y-3">
              {report.audit.findings.map((finding) => (
                <li key={finding.title} className="text-sm">
                  <p className={`font-medium ${SEVERITY_TONE[finding.severity] ?? ''}`}>
                    {finding.title}
                  </p>
                  <p className="text-muted-foreground mt-0.5">{finding.detail}</p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {report.unlocked ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Your fix plan</CardTitle>
            <CardDescription>Ranked by how much each one moves the number.</CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4">
              {plan.map((item) => (
                <li key={item.rank} className="flex gap-4">
                  <span className="bg-muted flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-medium">
                    {item.rank}
                  </span>
                  <div>
                    <p className="font-medium">
                      {item.title}{' '}
                      <Badge variant="secondary" className="ml-1 align-middle">
                        {item.impact} impact
                      </Badge>
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{item.why}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button render={<Link href={`/checkout?plan=audit&lead=${report.leadId}`} />}>
                Get the full audit — $297
              </Button>
              <Button render={<Link href={`/api/check/${report.leadId}/report.pdf`} />} variant="outline">
                Download the PDF
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-primary">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="size-4" /> Your fix plan is ready
            </CardTitle>
            <CardDescription>
              {plan.length || 'Several'} ranked fixes, the JSON-LD you are missing, and the PDF.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="text-muted-foreground mb-6 space-y-2 text-sm">
              <li>· The exact robots.txt and schema changes to make first</li>
              <li>· FAQ answers written for the questions you are losing</li>
              <li>· A downloadable PDF you can hand to your web developer</li>
            </ul>
            {/* A blurred taste of the detail, then the account gate. */}
            <div className="relative mb-6 overflow-hidden rounded-lg border">
              <ul className="text-muted-foreground space-y-2 p-4 text-sm blur-[5px] select-none" aria-hidden>
                <li>· Allow GPTBot and OAI-SearchBot in robots.txt</li>
                <li>· Add LocalBusiness schema with your service area</li>
                <li>· Answer the three questions you lose, in your own words</li>
                <li>· Publish llms.txt so assistants can read your pages</li>
              </ul>
              <div className="from-background absolute inset-0 bg-gradient-to-t to-transparent" aria-hidden />
            </div>
            {/* The account step opens over the report. Sending someone to
                another page here loses the thing they came to read. */}
            <div className="space-y-3">
              <AuthDialog
                callbackURL={`/check/${leadId}`}
                googleEnabled={googleEnabled}
                defaultMode="signup"
                trigger={
                  <Button size="lg" className="w-full active:translate-y-px">
                    Create a free account to see it
                  </Button>
                }
              />
              <p className="text-muted-foreground text-center text-xs">
                Already have one?{' '}
                <AuthDialog
                  callbackURL={`/check/${leadId}`}
                  googleEnabled={googleEnabled}
                  defaultMode="login"
                  trigger={<button type="button" className="underline">Log in</button>}
                />
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <p className="text-muted-foreground text-center text-xs">
        This report is private and not indexed by search engines.
      </p>
    </div>
  );
}

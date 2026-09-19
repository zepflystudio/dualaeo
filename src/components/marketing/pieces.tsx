import Link from 'next/link';
import { Check } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BRAND, FAQS, OFFER_LADDER, SAMPLE_REPORT } from '@/content/marketing';

/** Big number with a 0–100 arc. Server-rendered SVG, no client JS. */
export function ScoreDial({
  score,
  label,
  size = 160,
}: {
  score: number;
  label?: string;
  size?: number;
}) {
  const radius = size / 2 - 10;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.max(0, Math.min(100, score)) / 100) * circumference;

  return (
    <div className="inline-flex flex-col items-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Score ${score} out of 100`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-muted"
          strokeWidth={10}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          className="stroke-primary"
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text
          x="50%"
          y="50%"
          textAnchor="middle"
          dominantBaseline="central"
          className="fill-foreground text-4xl font-semibold"
          style={{ fontSize: size / 4 }}
        >
          {score}
        </text>
      </svg>
      {label ? <p className="text-muted-foreground mt-2 text-sm">{label}</p> : null}
    </div>
  );
}

export function EngineBar({ name, score }: { name: string; score: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-40 shrink-0 text-sm">{name}</span>
      <div className="bg-muted h-2 flex-1 overflow-hidden rounded-full">
        <div className="bg-primary h-full rounded-full" style={{ width: `${score}%` }} />
      </div>
      <span className="text-muted-foreground w-10 shrink-0 text-right text-sm tabular-nums">
        {score}
      </span>
    </div>
  );
}

/** The illustrative sample report on the homepage — always labelled as such. */
export function SampleReport() {
  return (
    <Card className="overflow-hidden">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              {SAMPLE_REPORT.business} — {SAMPLE_REPORT.city}
            </CardTitle>
            <CardDescription>What AI assistants say today</CardDescription>
          </div>
          <Badge variant="secondary">{BRAND.sampleNote}</Badge>
        </div>
      </CardHeader>
      <CardContent className="grid gap-8 md:grid-cols-[auto_1fr]">
        <ScoreDial score={SAMPLE_REPORT.score} label="Visibility score" />
        <div className="space-y-6">
          <div className="space-y-2">
            {SAMPLE_REPORT.engines.map((engine) => (
              <EngineBar key={engine.name} name={engine.name} score={engine.score} />
            ))}
          </div>
          <blockquote className="border-primary text-muted-foreground border-l-2 pl-4 text-sm italic">
            “{SAMPLE_REPORT.quote}”
          </blockquote>
          <div>
            <p className="mb-2 text-sm font-medium">Recommended instead</p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_REPORT.winners.map((winner) => (
                <Badge key={winner} variant="outline">
                  {winner}
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">What is holding them back</p>
            <ul className="text-muted-foreground space-y-1 text-sm">
              {SAMPLE_REPORT.findings.map((finding) => (
                <li key={finding}>• {finding}</li>
              ))}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function PricingCards({ ids = false }: { ids?: boolean }) {
  return (
    <div className="grid gap-6 lg:grid-cols-4">
      {OFFER_LADDER.map((tier) => (
        <Card
          key={tier.key}
          id={ids ? tier.key : undefined}
          className={tier.highlight ? 'border-primary shadow-lg' : undefined}
        >
          <CardHeader>
            {tier.highlight ? (
              <Badge className="mb-2 w-fit">Most popular</Badge>
            ) : null}
            <CardTitle>{tier.name}</CardTitle>
            <p className="mt-2">
              <span className="text-3xl font-semibold tracking-tight">{tier.price}</span>
              <span className="text-muted-foreground text-sm">{tier.cadence}</span>
            </p>
            <CardDescription className="mt-2">{tier.summary}</CardDescription>
          </CardHeader>
          <CardContent className="flex h-full flex-col justify-between gap-6">
            <ul className="space-y-2">
              {tier.features.map((feature) => (
                <li key={feature} className="flex gap-2 text-sm">
                  <Check className="text-primary mt-0.5 size-4 shrink-0" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <Button
              render={<Link href={tier.cta.href} />}
              variant={tier.highlight ? 'default' : 'outline'}
              className="w-full"
            >
              {tier.cta.label}
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Native details/summary so the FAQ works without JavaScript and is crawlable. */
export function FaqList({ items = FAQS }: { items?: { q: string; a: string }[] }) {
  return (
    <>
      <div className="divide-y rounded-lg border">
        {items.map((item) => (
          <details key={item.q} className="group px-5 py-4">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
              {item.q}
              <span className="text-muted-foreground shrink-0 transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="text-muted-foreground mt-3 leading-relaxed">{item.a}</p>
          </details>
        ))}
      </div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: items.map((item) => ({
              '@type': 'Question',
              name: item.q,
              acceptedAnswer: { '@type': 'Answer', text: item.a },
            })),
          }),
        }}
      />
    </>
  );
}

export function Steps({ steps }: { steps: { step: number; title: string; body: string }[] }) {
  return (
    <ol className="grid gap-6 md:grid-cols-2">
      {steps.map((step) => (
        <li key={step.step} className="flex gap-4">
          <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
            {step.step}
          </span>
          <div>
            <h3 className="font-medium">{step.title}</h3>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">{step.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function CtaBanner({
  title = 'See what AI says about you',
  body = 'Five real buyer questions, three AI engines, one honest score. Free, and no sales call.',
}: {
  title?: string;
  body?: string;
}) {
  return (
    <div className="bg-muted/50 rounded-2xl border px-6 py-12 text-center">
      <h2 className="balance text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h2>
      <p className="text-muted-foreground mx-auto mt-3 max-w-xl">{body}</p>
      <Button render={<Link href="/ai-visibility-checker" />} size="lg" className="mt-6">
        Run my free check
      </Button>
    </div>
  );
}

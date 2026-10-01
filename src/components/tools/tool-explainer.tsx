import Link from 'next/link';
import { ArrowRight, Check, Globe, ScanLine, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Section, SectionHeading } from '@/components/marketing/site-chrome';
import { toolByKey, TOOLS, type ToolKey } from '@/lib/tools/registry';

const STEP_ICON = [Globe, ScanLine, Wrench];

/**
 * What sits under a free tool: how it works in three steps, what it actually
 * looks at, and the other four tools. Every word comes from the registry, so a
 * tool and its page can never drift apart.
 */
export function ToolExplainer({ toolKey }: { toolKey: ToolKey }) {
  const tool = toolByKey(toolKey);
  if (!tool) return null;
  const others = TOOLS.filter((row) => row.key !== toolKey);

  return (
    <>
      <Section className="!py-12">
        <SectionHeading title={`How the ${tool.name.toLowerCase()} works`} />
        <ol className="grid gap-6 md:grid-cols-3">
          {tool.steps.map((step, index) => {
            const Icon = STEP_ICON[index] ?? Wrench;
            return (
              <li key={step.title} data-reveal data-reveal-delay={index * 80}>
                <Card className="h-full shadow-sm shadow-black/5 transition-transform duration-200 hover:-translate-y-0.5">
                  <CardContent className="pt-6">
                    <div className="mb-4 flex items-center gap-3">
                      <span className="bg-primary/10 text-primary flex size-11 items-center justify-center rounded-xl">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                        Step {index + 1}
                      </span>
                    </div>
                    <p className="font-medium">{step.title}</p>
                    <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed">{step.body}</p>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ol>
      </Section>

      <Section className="!py-12">
        <div className="grid items-start gap-10 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What it looks at</h2>
            <p className="text-muted-foreground mt-3 leading-relaxed">
              Nothing is guessed: the tool fetches your site and reports what it finds. The free AI
              visibility check adds what the assistants actually answer.
            </p>
            <Button render={<Link href="/ai-visibility-checker" />} className="group/cta mt-6">
              Run the free check
              <ArrowRight className="size-4 transition-transform duration-200 group-hover/cta:translate-x-0.5" aria-hidden />
            </Button>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2">
            {tool.checks.map((check) => (
              <li
                key={check}
                className="bg-card flex items-start gap-3 rounded-xl border p-4 text-sm shadow-sm shadow-black/5"
              >
                <Check className="text-primary mt-0.5 size-4 shrink-0" aria-hidden />
                {check}
              </li>
            ))}
          </ul>
        </div>
      </Section>

      <Section className="!py-12">
        <SectionHeading title="The other free tools" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((other, index) => (
            <Link
              key={other.key}
              href={other.path}
              data-reveal
              data-reveal-delay={index * 60}
              className="hover:border-primary group bg-card flex h-full flex-col rounded-xl border p-5 shadow-sm shadow-black/5 transition-all duration-200 hover:-translate-y-0.5"
            >
              <span className="flex items-center justify-between gap-3 font-medium">
                {other.name}
                <ArrowRight
                  className="text-muted-foreground group-hover:text-primary size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden
                />
              </span>
              <span className="text-muted-foreground mt-2 text-sm leading-relaxed">{other.summary}</span>
            </Link>
          ))}
        </div>
      </Section>
    </>
  );
}

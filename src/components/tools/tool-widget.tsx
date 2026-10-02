import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { emailToolResultAction } from '@/app/(marketing)/tools/actions';
import { countryLabel } from '@/lib/business';
import { prisma } from '@/lib/db';
import { guardByIp } from '@/lib/guard';
import { getProviderConfig } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { checkAiOverview } from '@/lib/tools/aio';
import { buildSchema, checkAiCrawlers, checkAiReadiness, generateLlmsTxt, ToolInputError } from '@/lib/tools/checks';
import { toolByKey, type ToolKey } from '@/lib/tools/registry';
import { CopyButton } from './copy-button';
import { CheckList, ScoreHeader } from './result-shell';
import { AuthDialog } from '@/components/auth/auth-dialog';
import { trackEvent } from '@/lib/analytics/events';
import { getSessionUser } from '@/lib/session';

export type ToolParams = Record<string, string | undefined>;


/** Runs a tool if the form was submitted (GET, so it works without JavaScript). */
async function run<T>(key: ToolKey, work: () => Promise<T>): Promise<{ result?: T; error?: string }> {
  const throttle = await guardByIp({
    bucket: `tool:${key}`,
    limit: key === 'aio' ? 10 : 30,
    windowSeconds: 3600,
    message: 'You have run this tool a lot in the last hour. Try again later.',
  });
  if (!throttle.ok) return { error: throttle.message };
  try {
    const result = await work();
    await trackEvent('tool_used', { tool: key });
    return { result };
  } catch (error) {
    if (error instanceof ToolInputError) return { error: error.message };
    if (error instanceof Error && error.name === 'SpendCapExceeded') {
      return { error: 'This tool has reached its limit for today. It resets at midnight UTC.' };
    }
    return { error: 'We could not complete that check. Make sure the site is online and try again.' };
  }
}

function EmailMe({ tool, target, resultPath, emailed }: { tool: ToolKey; target: string; resultPath: string; emailed?: string }) {
  if (emailed === '1') return <p className="text-sm">Sent. Check your inbox for the link.</p>;
  return (
    <form action={emailToolResultAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="tool" value={tool} />
      <input type="hidden" name="target" value={target} />
      <input type="hidden" name="resultPath" value={resultPath} />
      <div>
        <Label htmlFor={`${tool}-email`} className="mb-1 text-xs">
          Email me this result
        </Label>
        <Input id={`${tool}-email`} name="email" type="email" required placeholder="you@company.com" className="w-64" />
      </div>
      <Button type="submit" size="sm" variant="outline">
        Send
      </Button>
      {emailed === 'invalid' ? <p className="text-destructive w-full text-xs">Use a work or personal address, not a throwaway one.</p> : null}
      {emailed === 'limit' ? <p className="text-destructive w-full text-xs">Too many emails from this connection. Try later.</p> : null}
    </form>
  );
}

function FreeCheckCta() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">See how AI assistants answer for your business</CardTitle>
        <CardDescription>
          The free check asks ChatGPT, Perplexity and Google the questions your buyers ask, and shows who they name.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button render={<Link href="/ai-visibility-checker" />}>Run the free check</Button>
      </CardContent>
    </Card>
  );
}

function ErrorNote({ message }: { message?: string }) {
  return message ? <p className="border-destructive/40 bg-destructive/10 rounded-lg border p-3 text-sm">{message}</p> : null;
}

/**
 * The one thing a visitor has to do on a tool page. One line, a big field and
 * a button that presses — not a form to fill in.
 */
function DomainForm({
  path,
  field = 'url',
  value,
  button,
  label = 'Your website',
  placeholder = 'yourbusiness.com',
  note = 'Free. No account needed to start.',
}: {
  path: string;
  field?: string;
  value?: string;
  button: string;
  label?: string;
  placeholder?: string;
  note?: string;
}) {
  return (
    <form
      action={path}
      method="get"
      className="bg-card rounded-2xl border p-4 shadow-sm shadow-black/5 sm:p-5"
    >
      <Label htmlFor={`${path}-${field}`} className="mb-2 text-sm font-medium">
        {label}
      </Label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={`${path}-${field}`}
          name={field}
          required
          defaultValue={value ?? ''}
          placeholder={placeholder}
          className="h-12 w-full rounded-xl px-4 sm:flex-1"
        />
        <Button type="submit" size="lg" className="h-12 rounded-xl px-6 active:translate-y-px">
          {button}
        </Button>
      </div>
      <p className="text-muted-foreground mt-2 text-xs">{note}</p>
    </form>
  );
}

async function CrawlerTool({ params }: { params: ToolParams }) {
  const tool = toolByKey('crawler')!;
  const url = params.url?.trim();
  const outcome = url ? await run('crawler', () => checkAiCrawlers(url)) : {};
  const result = outcome.result;
  return (
    <div className="space-y-6">
      <DomainForm path={tool.path} value={url} button="Check robots.txt" />
      <ErrorNote message={outcome.error} />
      {result ? (
        <div className="space-y-4">
          <p className="text-sm">
            {result.robotsFound
              ? `${result.domain}/robots.txt: ${result.rows.filter((row) => row.allowed).length} of ${result.rows.length} AI crawlers allowed.`
              : `${result.domain} has no robots.txt, so every crawler is allowed by default.`}
          </p>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-3 text-left font-medium">Crawler</th>
                  <th className="p-3 text-left font-medium">Company</th>
                  <th className="p-3 text-left font-medium">What it does</th>
                  <th className="p-3 text-left font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {result.rows.map((row) => (
                  <tr key={row.agent}>
                    <td className="p-3 font-mono text-xs">{row.agent}</td>
                    <td className="p-3">{row.owner}</td>
                    <td className="text-muted-foreground p-3">{row.use}</td>
                    <td className="p-3">
                      <Badge variant={row.allowed ? 'secondary' : 'destructive'}>{row.allowed ? 'Allowed' : 'Blocked'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.fix ? (
            <div className="space-y-2">
              <p className="text-sm font-medium">Add these lines to robots.txt to let the blocked crawlers in:</p>
              <Textarea readOnly rows={Math.min(14, result.fix.split('\n').length + 1)} value={result.fix} className="font-mono text-xs" aria-label="robots.txt fix" />
              <CopyButton text={result.fix} />
            </div>
          ) : null}
          <EmailMe tool="crawler" target={result.domain} resultPath={`${tool.path}?url=${encodeURIComponent(result.domain)}`} emailed={params.emailed} />
        </div>
      ) : null}
    </div>
  );
}

async function LlmsTxtTool({ params }: { params: ToolParams }) {
  const tool = toolByKey('llms-txt')!;
  const url = params.url?.trim();
  const outcome = url ? await run('llms-txt', () => generateLlmsTxt(url)) : {};
  const result = outcome.result;
  return (
    <div className="space-y-6">
      <DomainForm path={tool.path} value={url} button="Generate llms.txt" />
      <ErrorNote message={outcome.error} />
      {result ? (
        <div className="space-y-3">
          <p className="text-sm">
            {result.sitemapFound
              ? `Read ${result.pages.length} page${result.pages.length === 1 ? '' : 's'} from the sitemap.`
              : 'No sitemap found, so this draft only covers the homepage.'}{' '}
            Edit the descriptions so they say what each page is for, then upload the file to your site root as /llms.txt.
          </p>
          <Textarea readOnly rows={16} value={result.text} className="font-mono text-xs" aria-label="llms.txt draft" />
          <div className="flex flex-wrap gap-2">
            <CopyButton text={result.text} />
            <Button render={<a href={`/api/tools/llms-txt?url=${encodeURIComponent(result.domain)}`} />} size="sm" variant="outline">
              Download llms.txt
            </Button>
          </div>
          <EmailMe tool="llms-txt" target={result.domain} resultPath={`${tool.path}?url=${encodeURIComponent(result.domain)}`} emailed={params.emailed} />
        </div>
      ) : null}
    </div>
  );
}

async function ReadinessTool({ params }: { params: ToolParams }) {
  const tool = toolByKey('readiness')!;
  const url = params.url?.trim();
  const outcome = url
    ? await run('readiness', async () => {
        const psi = await getProviderConfig('pagespeed').catch(() => ({}) as Record<string, string>);
        return checkAiReadiness(url, { pageSpeedKey: psi.apiKey ?? null });
      })
    : {};
  const result = outcome.result;
  return (
    <div className="space-y-6">
      <DomainForm path={tool.path} value={url} button="Check readiness" />
      <ErrorNote message={outcome.error} />
      {result ? (
        <div className="space-y-5">
          <ScoreHeader
            score={result.score}
            label={`AI readiness for ${result.domain}`}
            note={
              result.reachable
                ? `${result.checks.filter((check) => check.passed).length} of ${result.checks.length} checks pass.`
                : 'We could not load the homepage, so most checks below could not pass.'
            }
          />
          <CheckList checks={result.checks} />
          <EmailMe tool="readiness" target={result.domain} resultPath={`${tool.path}?url=${encodeURIComponent(result.domain)}`} emailed={params.emailed} />
        </div>
      ) : null}
    </div>
  );
}

async function SchemaTool({ params }: { params: ToolParams }) {
  const tool = toolByKey('schema')!;
  const industries = await prisma.industry.findMany({ where: { active: true }, select: { schemaTypes: true } });
  const types = [...new Set(['Organization', 'LocalBusiness', ...industries.flatMap((industry) => industry.schemaTypes)])].sort();
  const submitted = Boolean(params.name && params.url);
  const outcome = submitted
    ? await run('schema', async () => {
        const type = types.includes(params.type ?? '') ? params.type! : 'Organization';
        const url = /^https?:\/\//.test(params.url ?? '') ? params.url! : `https://${params.url}`;
        return buildSchema({
          type,
          name: params.name!.slice(0, 120),
          url,
          description: params.description?.slice(0, 300),
          phone: params.phone?.slice(0, 40),
          email: params.email?.slice(0, 120),
          street: params.street?.slice(0, 120),
          city: params.city?.slice(0, 80),
          region: params.region?.slice(0, 80),
          postalCode: params.postalCode?.slice(0, 20),
          country: params.country?.slice(0, 2).toUpperCase(),
          sameAs: (params.sameAs ?? '')
            .split(/\s+/)
            .filter((link) => /^https:\/\//.test(link))
            .slice(0, 8),
        });
      })
    : {};
  const field = (name: string, label: string, placeholder = '') => (
    <div>
      <Label htmlFor={`schema-${name}`} className="mb-1">
        {label}
      </Label>
      <Input id={`schema-${name}`} name={name} defaultValue={params[name] ?? ''} placeholder={placeholder} />
    </div>
  );
  return (
    <div className="space-y-6">
      <form action={tool.path} method="get" className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="schema-type" className="mb-1">
            Business type
          </Label>
          <NativeSelect id="schema-type" name="type" defaultValue={params.type ?? 'LocalBusiness'}>
            {types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </NativeSelect>
        </div>
        {field('name', 'Business name')}
        {field('url', 'Website', 'example.com')}
        {field('phone', 'Phone')}
        {field('email', 'Email')}
        {field('street', 'Street address')}
        {field('city', 'City')}
        {field('region', 'State, county or province')}
        {field('postalCode', 'ZIP or postcode')}
        {field('country', 'Country code', 'US')}
        <div className="sm:col-span-2">{field('description', 'One-line description')}</div>
        <div className="sm:col-span-2">{field('sameAs', 'Profile links (space separated)', 'https://www.yelp.com/biz/...')}</div>
        <div className="sm:col-span-2">
          <Button type="submit">Build JSON-LD</Button>
        </div>
      </form>
      <ErrorNote message={outcome.error} />
      {outcome.result ? (
        <div className="space-y-2">
          <p className="text-sm">Paste this inside a script tag with type=&quot;application/ld+json&quot; in the head of your homepage.</p>
          <Textarea readOnly rows={16} value={outcome.result} className="font-mono text-xs" aria-label="JSON-LD" />
          <CopyButton text={outcome.result} />
        </div>
      ) : null}
    </div>
  );
}

async function AioTool({ params }: { params: ToolParams }) {
  const tool = toolByKey('aio')!;
  const markets = await prisma.market.findMany({ where: { enabled: true }, orderBy: { sortOrder: 'asc' }, select: { code: true } });
  const q = params.q?.trim();
  const country = params.country ?? markets[0]?.code ?? 'US';
  const outcome = q ? await run('aio', () => checkAiOverview({ keyword: q, country })) : {};
  const result = outcome.result;
  return (
    <div className="space-y-6">
      <form action={tool.path} method="get" className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="aio-q" className="mb-1">
            Search
          </Label>
          <Input id="aio-q" name="q" required defaultValue={q ?? ''} placeholder="best family dentist in austin" />
        </div>
        <div>
          <Label htmlFor="aio-country" className="mb-1">
            Country
          </Label>
          <NativeSelect id="aio-country" name="country" defaultValue={country}>
            {markets.map((market) => (
              <option key={market.code} value={market.code}>
                {countryLabel(market.code)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" size="lg" className="h-12 w-full rounded-lg font-semibold">
            Check Google
          </Button>
        </div>
      </form>
      <ErrorNote message={outcome.error} />
      {result ? (
        <div className="space-y-3">
          <p className="text-sm font-medium">
            {result.hasOverview
              ? `Google shows an AI Overview for “${result.keyword}” in ${result.countryName}.`
              : `No AI Overview for “${result.keyword}” in ${result.countryName} right now.`}
          </p>
          {result.cited.length ? (
            <div>
              <p className="text-muted-foreground mb-2 text-sm">Sites it cites:</p>
              <ul className="space-y-1 text-sm">
                {result.cited.map((site) => (
                  <li key={site.url}>
                    <a href={site.url} rel="nofollow noopener" className="underline">
                      {site.host}
                    </a>
                    <span className="text-muted-foreground"> · {site.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <EmailMe
            tool="aio"
            target={result.keyword}
            resultPath={`${tool.path}?q=${encodeURIComponent(result.keyword)}&country=${result.country}`}
            emailed={params.emailed}
          />
        </div>
      ) : null}
    </div>
  );
}

const WIDGETS: Record<ToolKey, (props: { params: ToolParams }) => Promise<React.ReactElement>> = {
  crawler: CrawlerTool,
  'llms-txt': LlmsTxtTool,
  readiness: ReadinessTool,
  schema: SchemaTool,
  aio: AioTool,
};

/** A free tool, rendered on the server. Admins can switch any tool off in site settings. */
/** Shown in place of the result when a visitor presses run without an account. */
function LoginToRun({ tool, params, googleEnabled }: { tool: ToolKey; params: ToolParams; googleEnabled: boolean }) {
  const query = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString();
  const next = `${toolByKey(tool)?.path ?? '/tools'}${query ? `?${query}` : ''}`;

  return (
    <Card className="border-primary/40">
      <CardHeader>
        <CardTitle className="text-lg">Log in to run this tool</CardTitle>
        <CardDescription>
          Free to create. We keep your results so you can come back to them.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        <AuthDialog
          callbackURL={next}
          googleEnabled={googleEnabled}
          defaultMode="signup"
          trigger={<Button className="active:translate-y-px">Sign up free</Button>}
        />
        <AuthDialog
          callbackURL={next}
          googleEnabled={googleEnabled}
          defaultMode="login"
          trigger={
            <Button variant="outline" className="active:translate-y-px">
              Log in
            </Button>
          }
        />
      </CardContent>
    </Card>
  );
}

export async function ToolWidget({
  tool,
  params,
  showFreeCheckCta = true,
}: {
  tool: ToolKey;
  params: ToolParams;
  /** The hero closes on the check already, so it does not repeat it. */
  showFreeCheckCta?: boolean;
}) {
  const settings = await getSiteSettings().catch(() => null);
  if (settings?.flags.tools[tool] === false) {
    return <p className="text-muted-foreground rounded-lg border p-4 text-sm">This tool is switched off for now. The free check still works.</p>;
  }

  // The page and its copy stay public; running it is where we ask for an account.
  const submitted = Object.values(params).some((value) => Boolean(value && value.trim()));
  const user = await getSessionUser();
  const google = await getProviderConfig('google_oauth').catch(() => ({}) as Record<string, string>);
  const googleEnabled = Boolean(google.clientId && google.clientSecret);
  const Widget = WIDGETS[tool];

  return (
    <div className="space-y-10">
      {submitted && !user ? (
        <div className="space-y-6">
          <Widget params={{}} />
          <LoginToRun tool={tool} params={params} googleEnabled={googleEnabled} />
        </div>
      ) : (
        <Widget params={params} />
      )}
      {showFreeCheckCta ? <FreeCheckCta /> : null}
    </div>
  );
}

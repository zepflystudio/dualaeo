import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { prisma } from '@/lib/db';
import { getSetting } from '@/lib/settings';
import { getSiteSettings } from '@/lib/site-settings';
import { TOOLS } from '@/lib/tools/registry';
import { requireRole } from '@/lib/session';
import { saveEditableDocAction } from '../growth-actions';
import { saveBrandingAction, saveSiteSettingsAction, saveToolFlagsAction } from './settings-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

const TIMEZONES = ['UTC', 'Asia/Kolkata', 'Europe/London', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Australia/Sydney', 'America/Toronto'];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ doc?: string }> }) {
  await requireRole(['SUPER_ADMIN']);
  const { doc } = await searchParams;

  const [settings, authors, markets, writingRules] = await Promise.all([
    getSiteSettings(),
    prisma.user.findMany({ where: { role: { in: ['SUPER_ADMIN', 'TEAM'] } }, select: { id: true, name: true, email: true } }),
    prisma.market.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { cities: true } } } }),
    getSetting<string>(doc === 'writing_rules' ? 'writing_rules' : 'writing_rules', ''),
  ]);

  async function saveSite(formData: FormData) {
    'use server';
    await saveSiteSettingsAction({
      ...Object.fromEntries(formData),
      freeCheck: formData.get('freeCheck') === 'on',
      stripe: formData.get('stripe') === 'on',
      autopilot: formData.get('autopilot') === 'on',
    });
  }
  async function saveBranding(formData: FormData) {
    'use server';
    await saveBrandingAction(Object.fromEntries(formData));
  }
  async function saveTools(formData: FormData) {
    'use server';
    const tools = Object.fromEntries(TOOLS.map((tool) => [tool.key, formData.get(tool.key) === 'on']));
    await saveToolFlagsAction({ tools });
  }
  async function saveRules(formData: FormData) {
    'use server';
    await saveEditableDocAction({ key: 'writing_rules', value: String(formData.get('value') ?? '') });
  }

  return (
    <>
      <PageHeader title="Settings" description="Brand, company, markets, feature flags and the editable docs." />
      <TabIntro>These values appear on invoices, legal pages and every page that uses {'{{brand}}'} variables.</TabIntro>

      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Branding images</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4 text-sm">
            Every logo and visual on the marketing site. Paths are relative to /public, or a full
            URL. Leave one empty to fall back to the shipped file.
          </p>
          <form action={saveBranding} className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="logo">Logo (header, full wordmark)</Label>
              <Input id="logo" name="logo" defaultValue={settings.branding.logo} />
            </div>
            <div>
              <Label htmlFor="logoMark">Logo mark (square)</Label>
              <Input id="logoMark" name="logoMark" defaultValue={settings.branding.logoMark} />
            </div>
            <div>
              <Label htmlFor="hero">Hero visual (dashboard)</Label>
              <Input id="hero" name="hero" defaultValue={settings.branding.hero} />
            </div>
            <div>
              <Label htmlFor="report">Report visual</Label>
              <Input id="report" name="report" defaultValue={settings.branding.report} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="ogImage">Social share image (optional)</Label>
              <Input id="ogImage" name="ogImage" defaultValue={settings.branding.ogImage} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm">Save branding</Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Brand and company</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={saveSite} className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="brandName">Brand name</Label>
                <Input id="brandName" name="brandName" defaultValue={settings.brandName} required />
              </div>
              <div>
                <Label htmlFor="primaryDomain">Primary domain</Label>
                <Input id="primaryDomain" name="primaryDomain" defaultValue={settings.primaryDomain} required />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="logoUrl">Logo URL</Label>
                <Input id="logoUrl" name="logoUrl" defaultValue={settings.logoUrl ?? ''} />
              </div>
              <div>
                <Label htmlFor="legalEntity">Legal entity</Label>
                <Input id="legalEntity" name="legalEntity" defaultValue={settings.legalEntity} />
              </div>
              <div>
                <Label htmlFor="taxId">Tax ID</Label>
                <Input id="taxId" name="taxId" defaultValue={settings.taxId} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="address">Registered address</Label>
                <Input id="address" name="address" defaultValue={settings.address} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="invoiceNote">Invoice note (export wording)</Label>
                <Input id="invoiceNote" name="invoiceNote" defaultValue={settings.invoiceNote} />
              </div>
              <div>
                <Label htmlFor="supportEmail">Support email</Label>
                <Input id="supportEmail" name="supportEmail" type="email" defaultValue={settings.supportEmail} required />
              </div>
              <div>
                <Label htmlFor="bookingUrl">Booking URL</Label>
                <Input id="bookingUrl" name="bookingUrl" defaultValue={settings.bookingUrl} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="governingLaw">Governing law (used in the terms)</Label>
                <Input id="governingLaw" name="governingLaw" defaultValue={settings.governingLaw} placeholder="the laws of England and Wales" />
              </div>
              <div>
                <Label htmlFor="timezone">Timezone</Label>
                <NativeSelect id="timezone" name="timezone" defaultValue={settings.timezone}>
                  {TIMEZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div>
                <Label htmlFor="launchDate">Launch date</Label>
                <Input
                  id="launchDate"
                  name="launchDate"
                  type="date"
                  defaultValue={settings.launchDate ? settings.launchDate.toISOString().slice(0, 10) : ''}
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="defaultAuthorId">Default author</Label>
                <NativeSelect id="defaultAuthorId" name="defaultAuthorId" defaultValue={settings.defaultAuthorId ?? ''}>
                  <option value="">None</option>
                  {authors.map((author) => (
                    <option key={author.id} value={author.id}>
                      {author.name || author.email}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="freeCheck" defaultChecked={settings.flags.freeCheck} /> Free check on
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="stripe" defaultChecked={settings.flags.stripe} /> Stripe enabled
              </label>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" name="autopilot" defaultChecked={settings.flags.autopilot} /> Autopilot publishing on for every
                client (untick to pause all automatic approvals and publishing at once)
              </label>
              <div className="sm:col-span-2">
                <Button type="submit" size="sm">
                  Save settings
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Free tools</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={saveTools} className="space-y-2">
                {TOOLS.map((tool) => (
                  <label key={tool.key} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name={tool.key} defaultChecked={settings.flags.tools[tool.key] !== false} /> {tool.name}
                  </label>
                ))}
                <Button type="submit" size="sm">
                  Save tools
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Markets</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-1 text-sm">
                {markets.map((market) => (
                  <li key={market.code} className="flex justify-between">
                    <span>
                      {market.name} <span className="text-muted-foreground text-xs">({market.code})</span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {market.phase} · {market._count.cities} cities
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-muted-foreground mt-2 text-xs">Markets and cities are seeded from the catalog and used by every scan.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Writing rules (AI draft prompt)</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={saveRules} className="space-y-3">
                <Textarea name="value" rows={12} defaultValue={writingRules} className="font-mono text-[11px]" />
                <Button type="submit" size="sm">
                  Save rules
                </Button>
              </form>
              <p className="text-muted-foreground mt-2 text-xs">
                The content linter is never loosened from here: it reads `docs/content/banned-phrases.txt` and the rules in the repository.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

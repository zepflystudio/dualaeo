import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { prisma } from '@/lib/db';
import { hotLeads } from '@/lib/leads/events';
import { NURTURE_STEPS } from '@/lib/leads/nurture';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction, saveDealAction, stopNurtureAction } from '../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Leads & pipeline' };

const STAGES = ['NEW', 'CONTACTED', 'CALL_BOOKED', 'PROPOSAL', 'WON', 'LOST'] as const;

export default async function PipelinePage() {
  await requireRole(['SUPER_ADMIN']);
  const [deals, hot, nurture] = await Promise.all([
    prisma.deal.findMany({ orderBy: [{ nextStepAt: 'asc' }, { createdAt: 'desc' }], take: 200 }),
    hotLeads(10),
    prisma.leadNurture.findMany({ orderBy: { updatedAt: 'desc' }, take: 20 }),
  ]);

  const leadIds = nurture.map((row) => row.leadId);
  const leads = leadIds.length
    ? await prisma.lead.findMany({ where: { id: { in: leadIds } }, select: { id: true, businessName: true, email: true } })
    : [];
  const leadById = new Map(leads.map((lead) => [lead.id, lead]));

  async function move(formData: FormData) {
    'use server';
    await saveDealAction({
      id: String(formData.get('id')),
      title: String(formData.get('title')),
      stage: String(formData.get('stage')),
    });
  }
  async function create(formData: FormData) {
    'use server';
    await saveDealAction(Object.fromEntries(formData));
  }
  async function stop(formData: FormData) {
    'use server';
    await stopNurtureAction({ leadId: String(formData.get('leadId')), reason: 'replied' });
  }
  async function runNurtureNow() {
    'use server';
    await runGrowthJobAction({ queue: 'lead-nurture' });
  }

  return (
    <>
      <PageHeader title="Leads & pipeline" description="Hot leads, deals and the nurture sequence." />
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        Hot leads first: a personal reply beats any sequence.
      </TabIntro>

      <Card className="mb-6">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Hot leads</CardTitle>
        </CardHeader>
        <CardContent>
          {hot.length === 0 ? (
            <p className="text-muted-foreground text-sm">No hot leads right now.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {hot.map((row) => (
                <li key={row.lead.id} className="flex items-start justify-between gap-3">
                  <span>
                    <Link href={`/admin/leads/${row.lead.id}`} className="font-medium underline-offset-4 hover:underline">
                      {row.lead.businessName}
                    </Link>
                    <span className="text-muted-foreground block text-xs">{row.scored.reasons.join(' · ')}</span>
                  </span>
                  <Badge>{row.scored.score}</Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 lg:grid-cols-6">
        {STAGES.map((stage) => (
          <Card key={stage}>
            <CardHeader className="pb-2">
              <CardTitle className="text-xs">
                {stage}
                <span className="text-muted-foreground ml-1 font-normal">{deals.filter((deal) => deal.stage === stage).length}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {deals
                .filter((deal) => deal.stage === stage)
                .map((deal) => (
                  <div key={deal.id} className="rounded-md border p-2">
                    <p className="text-xs font-medium">{deal.title}</p>
                    {deal.value ? (
                      <p className="text-muted-foreground text-[11px]">
                        {Number(deal.value).toFixed(0)} {deal.currency}
                      </p>
                    ) : null}
                    {deal.nextStepAt ? (
                      <p className="text-muted-foreground text-[11px]">next: {deal.nextStepAt.toISOString().slice(0, 10)}</p>
                    ) : null}
                    <div className="mt-1 flex flex-wrap gap-1">
                      {STAGES.filter((target) => target !== stage).map((target) => (
                        <form key={target} action={move}>
                          <input type="hidden" name="id" value={deal.id} />
                          <input type="hidden" name="title" value={deal.title} />
                          <input type="hidden" name="stage" value={target} />
                          <Button type="submit" size="xs" variant="ghost">
                            {target.slice(0, 4).toLowerCase()}
                          </Button>
                        </form>
                      ))}
                    </div>
                  </div>
                ))}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Add a deal</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={create} className="space-y-3">
              <div>
                <Label htmlFor="title">Title</Label>
                <Input id="title" name="title" required />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="stage">Stage</Label>
                  <NativeSelect id="stage" name="stage" defaultValue="NEW">
                    {STAGES.map((stage) => (
                      <option key={stage} value={stage}>
                        {stage}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="value">Value</Label>
                  <Input id="value" name="value" type="number" min="0" step="1" />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="nextStep">Next step</Label>
                  <Input id="nextStep" name="nextStep" />
                </div>
                <div>
                  <Label htmlFor="nextStepAt">When</Label>
                  <Input id="nextStepAt" name="nextStepAt" type="date" />
                </div>
              </div>
              <div>
                <Label htmlFor="leadId">Lead id (optional)</Label>
                <Input id="leadId" name="leadId" />
              </div>
              <Button type="submit" size="sm">
                Save deal
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Nurture</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground mb-3 text-xs">
              {NURTURE_STEPS.map((step) => `Day ${step.day}: ${step.label}`).join(' · ')}. Stops on purchase, unsubscribe or a reply you mark.
            </p>
            <form action={runNurtureNow} className="mb-4">
              <Button type="submit" size="sm" variant="outline">
                Run nurture now
              </Button>
            </form>
            <ul className="space-y-2 text-sm">
              {nurture.map((row) => {
                const lead = leadById.get(row.leadId);
                return (
                  <li key={row.leadId} className="flex items-center justify-between gap-3">
                    <span>
                      {lead?.businessName ?? row.leadId}
                      <span className="text-muted-foreground block text-xs">
                        step {row.step}
                        {row.stoppedAt ? ` · stopped (${row.stopReason})` : row.nextAt ? ` · next ${row.nextAt.toISOString().slice(0, 10)}` : ''}
                      </span>
                    </span>
                    {!row.stoppedAt ? (
                      <form action={stop}>
                        <input type="hidden" name="leadId" value={row.leadId} />
                        <Button type="submit" size="xs" variant="ghost">
                          Stop
                        </Button>
                      </form>
                    ) : null}
                  </li>
                );
              })}
              {nurture.length === 0 ? <li className="text-muted-foreground">Nobody in the sequence yet.</li> : null}
            </ul>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

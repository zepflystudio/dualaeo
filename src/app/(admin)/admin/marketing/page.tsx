import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { dailyStreak, listChecklist } from '@/lib/checklists';
import { requireRole } from '@/lib/session';
import { seedGrowthAction, toggleChecklistAction } from '../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Marketing checklist' };

const ORDER = ['LAUNCH', 'DAILY', 'WEEKLY', 'MONTHLY'] as const;

export default async function MarketingChecklistPage() {
  await requireRole(['SUPER_ADMIN']);
  const [items, streak] = await Promise.all([listChecklist('MARKETING'), dailyStreak('MARKETING')]);

  async function tick(formData: FormData) {
    'use server';
    await toggleChecklistAction({ templateId: String(formData.get('templateId')), done: formData.get('done') === '1' });
  }
  async function seed() {
    'use server';
    await seedGrowthAction();
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/marketing/playbook', label: 'Marketing playbook' }}>
        The rhythm that keeps demand coming. Launch items are one-time; the rest repeat.
      </TabIntro>

      {items.length === 0 ? (
        <Card>
          <CardContent className="flex items-center justify-between gap-4 py-6">
            <p className="text-sm">No checklist yet.</p>
            <form action={seed}>
              <Button type="submit" size="sm">
                Seed playbooks
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        <>
          <Badge variant="secondary" className="mb-4">
            Daily streak: {streak}
          </Badge>
          <div className="space-y-6">
            {ORDER.map((frequency) => {
              const group = items.filter((item) => item.frequency === frequency);
              if (group.length === 0) return null;
              return (
                <Card key={frequency}>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      {frequency[0]}
                      {frequency.slice(1).toLowerCase()}
                      <span className="text-muted-foreground ml-2 text-sm font-normal">
                        {group.filter((item) => item.done).length}/{group.length}
                      </span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {group.map((item) => (
                      <form key={item.id} action={tick} className="flex items-start justify-between gap-3 border-b pb-3 last:border-0 last:pb-0">
                        <div>
                          <p className="text-sm font-medium">{item.title}</p>
                          <p className="text-muted-foreground text-xs">{item.detail}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.auto ? <Badge variant="secondary">auto</Badge> : null}
                          <input type="hidden" name="templateId" value={item.id} />
                          <input type="hidden" name="done" value={item.done ? '0' : '1'} />
                          <Button type="submit" size="sm" variant={item.done ? 'default' : 'outline'}>
                            {item.done ? 'Done' : 'Tick'}
                          </Button>
                        </div>
                      </form>
                    ))}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

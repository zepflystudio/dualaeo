import Link from 'next/link';
import { TabIntro } from '@/components/layout/admin-nav';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { runGrowthJobAction, saveCalendarItemAction } from '../../growth-actions';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Content calendar' };

const TYPES = ['GUIDE', 'BLOG', 'INDUSTRY', 'INDUSTRY_CITY', 'CITY', 'COUNTRY', 'ALTERNATIVE', 'SERVICE', 'TOOL', 'CORE', 'REPORT'];
const STATUSES = ['IDEA', 'BRIEFED', 'DRAFTING', 'REVIEW', 'SCHEDULED', 'PUBLISHED'] as const;

export default async function CalendarPage() {
  await requireRole(['SUPER_ADMIN']);
  const items = await prisma.contentCalendarItem.findMany({ orderBy: [{ dueDate: 'asc' }], take: 300 });

  const now = Date.now();
  const nextUp = items.filter(
    (item) => item.status !== 'PUBLISHED' && item.dueDate && item.dueDate.getTime() - now < 5 * 86_400_000 && item.dueDate.getTime() > now - 86_400_000,
  );

  async function create(formData: FormData) {
    'use server';
    await saveCalendarItemAction(Object.fromEntries(formData));
  }
  async function findOpportunities() {
    'use server';
    await runGrowthJobAction({ queue: 'seo-opportunities' });
  }

  const weeks = new Map<string, typeof items>();
  for (const item of items) {
    const key = item.dueDate ? item.dueDate.toISOString().slice(0, 10) : 'no date';
    weeks.set(key, [...(weeks.get(key) ?? []), item]);
  }

  return (
    <>
      <TabIntro playbook={{ href: '/admin/seo/playbook', label: 'SEO playbook' }}>
        Every planned page, with what it needs next. Research five days ahead so writing never starts cold.
      </TabIntro>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          {nextUp.length ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Next up in 5 days</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {nextUp.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3">
                    <Link href={`/admin/seo/calendar/${item.id}`} className="font-medium underline-offset-4 hover:underline">
                      {item.title}
                    </Link>
                    <Badge variant={item.briefMd ? 'secondary' : 'destructive'}>{item.briefMd ? item.status : 'needs brief'}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">All items ({items.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[...weeks.entries()].map(([date, group]) => (
                <div key={date}>
                  <p className="text-muted-foreground mb-2 text-xs font-medium uppercase">{date}</p>
                  <ul className="space-y-1 text-sm">
                    {group.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3">
                        <Link href={`/admin/seo/calendar/${item.id}`} className="underline-offset-4 hover:underline">
                          {item.title}
                        </Link>
                        <span className="flex items-center gap-2">
                          <span className="text-muted-foreground text-xs">{item.type}</span>
                          <Badge variant={item.status === 'PUBLISHED' ? 'default' : 'secondary'}>{item.status}</Badge>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Add an item</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={create} className="space-y-3">
                <div>
                  <Label htmlFor="title">Title</Label>
                  <Input id="title" name="title" required />
                </div>
                <div>
                  <Label htmlFor="path">Path</Label>
                  <Input id="path" name="path" placeholder="/guides/example" required />
                </div>
                <div>
                  <Label htmlFor="type">Type</Label>
                  <NativeSelect id="type" name="type" defaultValue="GUIDE">
                    {TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div>
                  <Label htmlFor="primaryKeyword">Primary keyword</Label>
                  <Input id="primaryKeyword" name="primaryKeyword" />
                </div>
                <div>
                  <Label htmlFor="dueDate">Due date</Label>
                  <Input id="dueDate" name="dueDate" type="date" />
                </div>
                <div>
                  <Label htmlFor="status">Status</Label>
                  <NativeSelect id="status" name="status" defaultValue="IDEA">
                    {STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button type="submit" size="sm">
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Opportunities</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground mb-3 text-xs">
                Adds IDEA items from Search Console gaps, unused keywords, data-gated city pages and phase-2 markets.
              </p>
              <form action={findOpportunities}>
                <Button type="submit" size="sm" variant="outline">
                  Find opportunities
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

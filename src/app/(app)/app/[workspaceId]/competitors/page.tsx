import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { getCompetitorBreakdown } from '@/lib/dashboard/queries';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Competitors' };

export default async function CompetitorsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const competitors = await getCompetitorBreakdown(workspaceId);

  return (
    <>
      <PageHeader
        title="Competitors"
        description="Who the assistants name instead of you, and the reason they give."
      />

      {competitors.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground pt-6 text-sm">
            No competitors recorded yet — they appear after your first scan.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {competitors.map((competitor) => (
            <Card key={competitor.name}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-lg">{competitor.name}</CardTitle>
                    {competitor.domain ? (
                      <CardDescription>{competitor.domain}</CardDescription>
                    ) : null}
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-semibold tabular-nums">
                      {competitor.shareOfVoice}%
                    </p>
                    <p className="text-muted-foreground text-xs">share of voice</p>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Progress value={competitor.shareOfVoice} />
                <p className="text-muted-foreground text-sm">
                  Named {competitor.mentions} times across your questions.
                </p>
                {competitor.why ? (
                  <blockquote className="border-primary text-muted-foreground border-l-2 pl-4 text-sm italic">
                    “{competitor.why}”
                  </blockquote>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { ASSET_TYPE_LABEL, getFixTimeline } from '@/lib/dashboard/queries';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'What we fixed' };

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: 'Live',
  CLIENT_APPROVED: 'Approved — publishing',
  FAILED: 'Publish failed — we are on it',
};

export default async function FixesPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const timeline = await getFixTimeline(workspaceId);

  return (
    <>
      <PageHeader title="What we fixed" description="Everything approved and shipped, newest first." />

      {timeline.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground pt-6 text-sm">
            Nothing has shipped yet. Approved work shows up here with a link to the live page.
          </CardContent>
        </Card>
      ) : (
        <ol className="relative space-y-6 border-l pl-6">
          {timeline.map((entry) => (
            <li key={entry.id} className="relative">
              <span className="bg-primary absolute -left-[1.6rem] top-1.5 size-3 rounded-full" />
              <p className="text-muted-foreground text-xs">
                {entry.at.toISOString().slice(0, 10)}
              </p>
              <p className="mt-1 font-medium">{entry.title}</p>
              <p className="text-muted-foreground mt-0.5 text-sm">
                {ASSET_TYPE_LABEL[entry.type] ?? entry.type}
                {' · '}
                <Badge
                  variant={entry.status === 'FAILED' ? 'destructive' : 'secondary'}
                  className="align-middle"
                >
                  {STATUS_LABEL[entry.status] ?? entry.status}
                </Badge>
              </p>
              {entry.publishedUrl ? (
                <a
                  href={entry.publishedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary mt-1 inline-block text-sm underline"
                >
                  View live page
                </a>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

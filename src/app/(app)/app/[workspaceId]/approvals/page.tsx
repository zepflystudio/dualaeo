import { PageHeader } from '@/components/layout/app-shell';
import { Card, CardContent } from '@/components/ui/card';
import {
  ASSET_TYPE_LABEL,
  AUTO_APPROVE_UNLOCK_DAYS,
  autoApproveUnlocked,
} from '@/lib/dashboard/queries';
import { prisma } from '@/lib/db';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';
import { ApprovalCard, type ApprovalItem } from './approval-card';
import { AutoApproveToggle } from './auto-approve-toggle';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Approvals' };

export default async function ApprovalsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  const { workspace } = await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const assets = await prisma.asset.findMany({
    where: { workspaceId, status: 'TEAM_APPROVED' },
    orderBy: { updatedAt: 'asc' },
  });

  const items: ApprovalItem[] = assets.map((asset) => ({
    id: asset.id,
    title: asset.title,
    typeLabel: ASSET_TYPE_LABEL[asset.type] ?? asset.type,
    content: asset.content,
    targetUrl: asset.targetUrl,
    createdAt: asset.createdAt.toISOString().slice(0, 10),
    reviewNote: asset.reviewNote,
  }));

  const unlocked = autoApproveUnlocked(workspace.createdAt);
  const daysRemaining = Math.max(
    0,
    Math.ceil(
      AUTO_APPROVE_UNLOCK_DAYS -
        (Date.now() - workspace.createdAt.getTime()) / (24 * 60 * 60 * 1000),
    ),
  );

  return (
    <>
      <PageHeader
        title="Approvals"
        description={
          items.length === 0
            ? 'Nothing is waiting for you.'
            : `${items.length} item(s) reviewed by our team and waiting for your go-ahead.`
        }
      />

      <div className="mb-8">
        <AutoApproveToggle
          workspaceId={workspaceId}
          enabled={workspace.autoApprove}
          unlocked={unlocked}
          daysRemaining={daysRemaining}
        />
      </div>

      {items.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground pt-6 text-sm">
            Nothing to approve right now. New drafts land here after our team has checked them.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {items.map((item) => (
            <ApprovalCard key={item.id} item={item} />
          ))}
        </div>
      )}
    </>
  );
}

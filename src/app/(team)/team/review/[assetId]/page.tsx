import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { validateJsonLd } from '@/lib/assets/generate';
import { ASSET_TYPE_LABEL } from '@/lib/dashboard/queries';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { assertTeamAccess } from '@/lib/team/tasks';
import { ReviewEditor, type ReviewAsset } from './review-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review' };

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ assetId: string }>;
}) {
  const user = await requireRole(['TEAM', 'SUPER_ADMIN']);
  const { assetId } = await params;

  const asset = await prisma.asset.findUnique({
    where: { id: assetId },
    include: { workspace: { select: { id: true, name: true, domain: true } } },
  });
  if (!asset) notFound();

  try {
    await assertTeamAccess({
      userId: user.id,
      isAdmin: user.role === 'SUPER_ADMIN',
      workspaceId: asset.workspaceId,
    });
  } catch {
    notFound();
  }

  const jsonLdSource =
    asset.type === 'SCHEMA'
      ? asset.content
      : asset.type === 'FAQ'
        ? (asset.content.split('<!-- JSON-LD -->')[1] ?? '')
        : null;
  const validation = jsonLdSource ? validateJsonLd(jsonLdSource.trim()) : null;

  const model: ReviewAsset = {
    id: asset.id,
    title: asset.title,
    type: asset.type,
    typeLabel: ASSET_TYPE_LABEL[asset.type] ?? asset.type,
    status: asset.status,
    content: asset.content,
    targetUrl: asset.targetUrl,
    reviewNote: asset.reviewNote,
    workspaceName: asset.workspace.name,
    workspaceId: asset.workspace.id,
    jsonLdValid: validation ? validation.valid : null,
    jsonLdError: validation?.error ?? null,
  };

  return (
    <>
      <PageHeader
        title={asset.title}
        description={`${asset.workspace.name} · ${asset.workspace.domain}`}
        actions={
          <>
            <Badge variant="secondary">{asset.status.replace('_', ' ').toLowerCase()}</Badge>
            <Link
              href={`/team/clients/${asset.workspaceId}`}
              className="text-muted-foreground text-sm hover:underline"
            >
              Client 360 →
            </Link>
          </>
        }
      />
      <ReviewEditor asset={model} />
    </>
  );
}

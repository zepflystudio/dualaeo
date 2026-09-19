import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { EMAIL_TEMPLATES, renderTemplatePreview } from '@/lib/email-templates';
import { requireRole } from '@/lib/session';
import { ResendButton } from './resend-button';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Emails' };

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive'> = {
  SENT: 'default',
  QUEUED: 'secondary',
  FAILED: 'destructive',
  BOUNCED: 'destructive',
};

export default async function EmailsPage({
  searchParams,
}: {
  searchParams: Promise<{ template?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const { template } = await searchParams;
  const selected = EMAIL_TEMPLATES.includes(template as (typeof EMAIL_TEMPLATES)[number])
    ? template!
    : EMAIL_TEMPLATES[0];

  const [logs, sent, failed, byTemplate] = await Promise.all([
    prisma.emailLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.emailLog.count({ where: { status: 'SENT' } }),
    prisma.emailLog.count({ where: { status: { in: ['FAILED', 'BOUNCED'] } } }),
    prisma.emailLog.groupBy({ by: ['template'], _count: { _all: true } }),
  ]);

  const counts = new Map(byTemplate.map((row) => [row.template, row._count._all]));
  const preview = renderTemplatePreview(selected);

  return (
    <>
      <PageHeader title="Emails" description="Everything the platform has sent, and why." />

      <StatGrid>
        <StatCard label="Sent" value={String(sent)} tone="good" />
        <StatCard label="Failed" value={String(failed)} tone={failed > 0 ? 'bad' : 'default'} />
        <StatCard label="Templates" value={String(EMAIL_TEMPLATES.length)} />
        <StatCard label="Logged" value={String(sent + failed)} hint="All time" />
      </StatGrid>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Template preview</CardTitle>
          <CardDescription>{preview.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {EMAIL_TEMPLATES.map((name) => (
              <Button
                key={name}
                size="sm"
                variant={name === selected ? 'default' : 'outline'}
                render={<Link href={`/admin/emails?template=${name}`} />}
              >
                {name}
                {counts.get(name) ? (
                  <span className="text-muted-foreground ml-1">({counts.get(name)})</span>
                ) : null}
              </Button>
            ))}
          </div>

          <div className="rounded-lg border">
            <p className="bg-muted/50 border-b px-4 py-2 text-sm font-medium">
              Subject: {preview.subject}
            </p>
            <div
              className="prose-sm p-4 text-sm [&_a]:text-primary [&_a]:underline [&_h2]:mb-2 [&_h2]:font-medium"
              dangerouslySetInnerHTML={{ __html: preview.html }}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="text-lg">Recent sends</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Template</TableHead>
                <TableHead>Provider</TableHead>
                <TableHead>Status</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell className="text-muted-foreground text-xs">
                    {log.createdAt.toISOString().slice(0, 16).replace('T', ' ')}
                  </TableCell>
                  <TableCell className="text-sm">{log.to}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{log.template}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{log.provider}</TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[log.status] ?? 'secondary'}>
                      {log.status.toLowerCase()}
                    </Badge>
                    {log.error ? (
                      <span className="text-destructive ml-2 text-xs">{log.error}</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right">
                    <ResendButton emailLogId={log.id} />
                  </TableCell>
                </TableRow>
              ))}
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-muted-foreground text-center">
                    Nothing sent yet.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}

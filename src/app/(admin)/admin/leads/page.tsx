import Link from 'next/link';
import { PageHeader } from '@/components/layout/app-shell';
import { StatCard, StatGrid } from '@/components/admin/stat-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { prisma } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { ExportLink } from '@/components/admin/export-link';
import { HotToggle } from './hot-toggle';
import { locationLine } from '@/lib/business';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Leads' };

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  await requireRole(['SUPER_ADMIN']);
  const { filter } = await searchParams;

  const where =
    filter === 'converted'
      ? { convertedWorkspaceId: { not: null } }
      : filter === 'verified'
        ? { emailVerifiedAt: { not: null } }
        : filter === 'waitlist'
          ? { source: 'waitlist' }
          : {};

  const [leads, total, verified, converted, waitlist] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        convertedWorkspace: { select: { id: true, name: true } },
        publicProfiles: { select: { slug: true }, take: 1 },
        industry: { select: { name: true } },
      },
    }),
    prisma.lead.count(),
    prisma.lead.count({ where: { emailVerifiedAt: { not: null } } }),
    prisma.lead.count({ where: { convertedWorkspaceId: { not: null } } }),
    prisma.lead.count({ where: { source: 'waitlist' } }),
  ]);

  const filters = [
    { key: '', label: 'All' },
    { key: 'verified', label: 'Email verified' },
    { key: 'converted', label: 'Converted' },
    { key: 'waitlist', label: 'Waitlisted' },
  ];

  return (
    <>
      <PageHeader
        title="Leads"
        description="Free checks, whether they unlocked the report, and what happened next."
        actions={
          <ExportLink href="/api/admin/export/leads" />
        }
      />

      <StatGrid>
        <StatCard label="Leads" value={String(total)} />
        <StatCard
          label="Email verified"
          value={String(verified)}
          hint={total > 0 ? `${Math.round((verified / total) * 100)}% of leads` : undefined}
        />
        <StatCard
          label="Converted"
          value={String(converted)}
          tone="good"
          hint={verified > 0 ? `${Math.round((converted / verified) * 100)}% of verified` : undefined}
        />
        <StatCard label="Waitlisted" value={String(waitlist)} hint="Hit the daily free-check cap" />
      </StatGrid>

      <div className="mt-6 mb-4 flex flex-wrap gap-2">
        {filters.map((item) => (
          <Button
            key={item.key || 'all'}
            size="sm"
            variant={(filter ?? '') === item.key ? 'default' : 'outline'}
            render={<Link href={item.key ? `/admin/leads?filter=${item.key}` : '/admin/leads'} />}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <Card>
        <CardContent className="overflow-x-auto pt-6">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Business</TableHead>
                <TableHead>Email</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Report</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Converted</TableHead>
                <TableHead>Created</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {leads.map((lead) => {
                const utm = (lead.utm ?? {}) as Record<string, unknown>;
                const hot = utm.hot === true;
                return (
                  <TableRow key={lead.id}>
                    <TableCell>
                      <span className="font-medium">{lead.businessName}</span>
                      <span className="text-muted-foreground block text-xs">
                        {lead.domain} · {locationLine(lead)}
                        {lead.industry ? ` · ${lead.industry.name}` : ''}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">
                      {lead.email}
                      {lead.emailVerifiedAt ? (
                        <Badge variant="secondary" className="ml-2">
                          verified
                        </Badge>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{lead.score ?? '—'}</TableCell>
                    <TableCell>
                      <Link href={`/check/${lead.id}`} className="text-primary text-sm underline">
                        Open
                      </Link>
                      {lead.publicProfiles[0] ? (
                        <Link
                          href={`/b/${lead.publicProfiles[0].slug}`}
                          className="text-muted-foreground ml-2 text-xs underline"
                        >
                          profile
                        </Link>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {lead.source}
                      {typeof utm.utm_source === 'string' ? ` · ${utm.utm_source}` : ''}
                    </TableCell>
                    <TableCell>
                      {lead.convertedWorkspace ? (
                        <Link
                          href={`/team/clients/${lead.convertedWorkspace.id}`}
                          className="text-sm hover:underline"
                        >
                          {lead.convertedWorkspace.name}
                        </Link>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {lead.createdAt.toISOString().slice(0, 10)}
                    </TableCell>
                    <TableCell className="text-right">
                      <HotToggle leadId={lead.id} hot={hot} />
                    </TableCell>
                  </TableRow>
                );
              })}
              {leads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-muted-foreground text-center">
                    No leads match this filter.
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

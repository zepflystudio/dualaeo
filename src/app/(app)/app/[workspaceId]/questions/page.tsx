import { Check, Minus } from 'lucide-react';
import { PageHeader } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { getQuestionBreakdown } from '@/lib/dashboard/queries';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Questions' };

export default async function QuestionsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const user = await requireUser();
  const { workspaceId } = await params;
  await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);

  const rows = await getQuestionBreakdown(workspaceId);
  const engines = rows[0]?.perEngine.map((engine) => engine.displayName) ?? [];
  const won = rows.filter((row) => row.won).length;

  return (
    <>
      <PageHeader
        title="Questions"
        description={
          rows.length === 0
            ? 'No scan results yet.'
            : `You are named for ${won} of ${rows.length} buyer questions. Lost questions are listed first.`
        }
      />

      {rows.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground pt-6 text-sm">
            Your first scan has not finished yet. This fills in as soon as it does.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="overflow-x-auto pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[280px]">Buyer question</TableHead>
                  {engines.map((engine) => (
                    <TableHead key={engine} className="text-center">
                      {engine}
                    </TableHead>
                  ))}
                  <TableHead className="text-right">Best rank</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.prompt}>
                    <TableCell>
                      <span className="font-medium">{row.prompt}</span>
                      <Badge
                        variant={row.won ? 'default' : 'secondary'}
                        className="ml-2 align-middle"
                      >
                        {row.won ? 'won' : 'lost'}
                      </Badge>
                    </TableCell>
                    {row.perEngine.map((engine) => (
                      <TableCell key={engine.displayName} className="text-center">
                        {engine.mentioned ? (
                          <span className="inline-flex items-center gap-1 text-sm">
                            <Check className="text-primary size-4" />
                            {engine.position ? `#${engine.position}` : ''}
                          </span>
                        ) : (
                          <Minus className="text-muted-foreground inline size-4" />
                        )}
                      </TableCell>
                    ))}
                    <TableCell className="text-right tabular-nums">
                      {row.bestPosition ? `#${row.bestPosition}` : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </>
  );
}

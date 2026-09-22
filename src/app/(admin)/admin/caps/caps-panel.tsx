'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { deleteSpendCapAction, saveSpendCapAction } from './actions';

export type CapRow = {
  id: string;
  scope: 'GLOBAL_DAILY' | 'FREE_CHECK_DAILY' | 'TOOLS_DAILY' | 'SEED_SCAN' | 'WORKSPACE_MONTHLY';
  workspaceId: string | null;
  workspaceName: string | null;
  limitUsd: number;
  action: 'BLOCK' | 'ALERT';
  spentUsd: number;
};

export type WorkspaceOption = { id: string; name: string };

const SCOPE_LABEL: Record<CapRow['scope'], string> = {
  GLOBAL_DAILY: 'Platform · daily',
  FREE_CHECK_DAILY: 'Free checks · daily',
  TOOLS_DAILY: 'Free tools · daily',
  SEED_SCAN: 'Seed scans · daily',
  WORKSPACE_MONTHLY: 'Workspace · monthly',
};

export function CapsPanel({
  caps,
  workspaces,
}: {
  caps: CapRow[];
  workspaces: WorkspaceOption[];
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const element = event.currentTarget;
    startTransition(async () => {
      const result = await saveSpendCapAction(Object.fromEntries(form.entries()));
      if (result.ok) {
        toast.success(result.message);
        element.reset();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Active caps</CardTitle>
          <CardDescription>
            A BLOCK cap stops provider calls and pauses jobs; an ALERT cap only notifies admins.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Scope</TableHead>
                <TableHead>Target</TableHead>
                <TableHead className="text-right">Spent</TableHead>
                <TableHead className="text-right">Limit</TableHead>
                <TableHead className="w-40">Usage</TableHead>
                <TableHead>On breach</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {caps.map((cap) => {
                const pct = cap.limitUsd > 0 ? (cap.spentUsd / cap.limitUsd) * 100 : 0;
                return (
                  <TableRow key={cap.id}>
                    <TableCell className="font-medium">{SCOPE_LABEL[cap.scope]}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {cap.workspaceName ?? 'All workspaces'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      ${cap.spentUsd.toFixed(2)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      ${cap.limitUsd.toFixed(2)}
                    </TableCell>
                    <TableCell>
                      <Progress value={Math.min(100, pct)} />
                      <span className="text-muted-foreground text-xs">{pct.toFixed(0)}%</span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={cap.action === 'BLOCK' ? 'destructive' : 'secondary'}>
                        {cap.action}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const result = await deleteSpendCapAction({ id: cap.id });
                            if (result.ok) toast.success(result.message);
                            else toast.error(result.message);
                          })
                        }
                      >
                        Remove
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {caps.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground text-center">
                    No caps configured — spend is unlimited.
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Add or update a cap</CardTitle>
          <CardDescription>
            Saving a scope that already exists replaces its limit and breach action.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="grid gap-4 sm:grid-cols-4">
            <div>
              <Label htmlFor="scope" className="mb-2">
                Scope
              </Label>
              <Select name="scope" defaultValue="GLOBAL_DAILY">
                <SelectTrigger id="scope">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="GLOBAL_DAILY">Platform · daily</SelectItem>
                  <SelectItem value="FREE_CHECK_DAILY">Free checks · daily</SelectItem>
                  <SelectItem value="TOOLS_DAILY">Free tools · daily</SelectItem>
                  <SelectItem value="SEED_SCAN">Seed scans · daily</SelectItem>
                  <SelectItem value="WORKSPACE_MONTHLY">Workspace · monthly</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="workspaceId" className="mb-2">
                Workspace
              </Label>
              <Select name="workspaceId" defaultValue="">
                <SelectTrigger id="workspaceId">
                  <SelectValue placeholder="All workspaces" />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((workspace) => (
                    <SelectItem key={workspace.id} value={workspace.id}>
                      {workspace.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="limitUsd" className="mb-2">
                Limit (USD)
              </Label>
              <Input id="limitUsd" name="limitUsd" type="number" step="0.01" min="0" required />
            </div>
            <div>
              <Label htmlFor="action" className="mb-2">
                On breach
              </Label>
              <Select name="action" defaultValue="BLOCK">
                <SelectTrigger id="action">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="BLOCK">Block calls</SelectItem>
                  <SelectItem value="ALERT">Alert only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:col-span-4">
              <Button type="submit" size="sm" disabled={pending}>
                {pending ? 'Saving…' : 'Save cap'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { clientApproveAction, clientRequestChangesAction } from './actions';

export type ApprovalItem = {
  id: string;
  title: string;
  typeLabel: string;
  content: string;
  targetUrl: string | null;
  createdAt: string;
  reviewNote: string | null;
};

export function ApprovalCard({ item }: { item: ApprovalItem }) {
  const [pending, startTransition] = useTransition();
  const [changesOpen, setChangesOpen] = useState(false);
  const [note, setNote] = useState('');
  const [expanded, setExpanded] = useState(false);

  const preview = expanded ? item.content : item.content.slice(0, 700);

  return (
    <Card data-testid="approval-card">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">{item.title}</CardTitle>
            <CardDescription>
              {item.typeLabel} · drafted {item.createdAt}
              {item.targetUrl ? ` · for ${item.targetUrl}` : ''}
            </CardDescription>
          </div>
          <Badge variant="secondary">Reviewed by our team</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <pre className="bg-muted/50 max-h-96 overflow-auto rounded-lg border p-4 text-xs leading-relaxed whitespace-pre-wrap">
          {preview}
          {!expanded && item.content.length > 700 ? '…' : ''}
        </pre>
        {item.content.length > 700 ? (
          <Button variant="ghost" size="sm" onClick={() => setExpanded((value) => !value)}>
            {expanded ? 'Show less' : 'Show everything'}
          </Button>
        ) : null}

        <div className="flex flex-wrap gap-3">
          <Button
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await clientApproveAction({ assetId: item.id });
                if (result.ok) toast.success(result.message);
                else toast.error(result.message);
              })
            }
          >
            {pending ? 'Working…' : 'Approve and publish'}
          </Button>
          <Button variant="outline" onClick={() => setChangesOpen(true)} disabled={pending}>
            Request changes
          </Button>
        </div>
      </CardContent>

      <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>What should we change?</DialogTitle>
            <DialogDescription>
              This goes straight to the person who wrote it. Be as specific as you like.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={5}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="The service area is wrong — we do not cover Round Rock."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangesOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await clientRequestChangesAction({ assetId: item.id, note });
                  if (result.ok) {
                    toast.success(result.message);
                    setChangesOpen(false);
                    setNote('');
                  } else {
                    toast.error(result.message);
                  }
                })
              }
            >
              {pending ? 'Sending…' : 'Send to the team'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

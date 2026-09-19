'use client';

import { useMemo, useState, useTransition } from 'react';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { sanitizeAiHtml } from '@/lib/sanitize';
import { diffLines, diffStats } from '@/lib/team/diff';
import {
  regenerateAssetAction,
  saveAssetAction,
  teamApproveAction,
  teamRequestChangesAction,
} from '../../actions';

export type ReviewAsset = {
  id: string;
  title: string;
  typeLabel: string;
  type: string;
  status: string;
  content: string;
  targetUrl: string | null;
  reviewNote: string | null;
  workspaceName: string;
  workspaceId: string;
  jsonLdValid: boolean | null;
  jsonLdError: string | null;
};

/** JSON-LD and FAQ blocks are code; pages and posts are prose. */
function isCode(type: string): boolean {
  return type === 'SCHEMA' || type === 'FAQ' || type === 'LLMS_TXT';
}

export function ReviewEditor({ asset }: { asset: ReviewAsset }) {
  const [content, setContent] = useState(asset.content);
  const [pending, startTransition] = useTransition();
  const [changesOpen, setChangesOpen] = useState(false);
  const [note, setNote] = useState('');

  const dirty = content !== asset.content;
  const diff = useMemo(() => diffLines(asset.content, content), [asset.content, content]);
  const stats = diffStats(diff);

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card className="flex flex-col">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Draft</CardTitle>
            {dirty ? (
              <Badge variant="secondary">
                +{stats.added} −{stats.removed} unsaved
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            {asset.typeLabel}
            {asset.targetUrl ? ` · ${asset.targetUrl}` : ''}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-4">
          <Textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={26}
            className="font-mono text-xs"
            spellCheck={!isCode(asset.type)}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={pending || !dirty}
              onClick={() => run(() => saveAssetAction({ assetId: asset.id, content }))}
            >
              {pending ? 'Saving…' : 'Save draft'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => regenerateAssetAction({ assetId: asset.id }))}
            >
              Regenerate
            </Button>
            {dirty ? (
              <Button size="sm" variant="ghost" onClick={() => setContent(asset.content)}>
                Discard edits
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Preview</CardTitle>
            <CardDescription>What the client sees before approving.</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="preview">
              <TabsList>
                <TabsTrigger value="preview">Rendered</TabsTrigger>
                <TabsTrigger value="diff">Diff</TabsTrigger>
              </TabsList>

              <TabsContent value="preview" className="pt-4">
                {asset.type === 'FAQ' ? (
                  <iframe
                    title="Rendered preview"
                    // Sandboxed and sanitised: AI-drafted HTML never executes,
                    // here or on the client's site.
                    sandbox=""
                    srcDoc={sanitizeAiHtml(content.split('<!-- JSON-LD -->')[0])}
                    className="h-[28rem] w-full rounded-lg border bg-white"
                  />
                ) : (
                  <pre className="bg-muted/50 max-h-[28rem] overflow-auto rounded-lg border p-4 text-xs leading-relaxed whitespace-pre-wrap">
                    {content}
                  </pre>
                )}
              </TabsContent>

              <TabsContent value="diff" className="pt-4">
                {stats.added === 0 && stats.removed === 0 ? (
                  <p className="text-muted-foreground text-sm">No changes yet.</p>
                ) : (
                  <pre className="max-h-[28rem] overflow-auto rounded-lg border text-xs leading-relaxed">
                    {diff.map((line, index) => (
                      <div
                        key={index}
                        className={
                          line.kind === 'added'
                            ? 'bg-primary/10 text-foreground px-3'
                            : line.kind === 'removed'
                              ? 'bg-destructive/10 text-muted-foreground px-3 line-through'
                              : 'text-muted-foreground px-3'
                        }
                      >
                        {line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '- ' : '  '}
                        {line.text || ' '}
                      </div>
                    ))}
                  </pre>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        {asset.jsonLdValid === false ? (
          <div className="border-destructive/40 bg-destructive/10 rounded-lg border p-4 text-sm">
            <strong>JSON-LD does not validate.</strong> {asset.jsonLdError}
          </div>
        ) : null}

        {asset.reviewNote ? (
          <div className="bg-muted/50 rounded-lg border p-4 text-sm">
            <p className="font-medium">Note on this draft</p>
            <p className="text-muted-foreground mt-1">{asset.reviewNote}</p>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Decision</CardTitle>
            <CardDescription>
              Approving sends it to {asset.workspaceName} for their sign-off.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button
              disabled={pending || asset.jsonLdValid === false}
              onClick={() => run(() => teamApproveAction({ assetId: asset.id, content }))}
            >
              {pending ? 'Working…' : 'Approve'}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => setChangesOpen(true)}>
              Request changes
            </Button>
          </CardContent>
        </Card>
      </div>

      <Dialog open={changesOpen} onOpenChange={setChangesOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send back to draft</DialogTitle>
            <DialogDescription>
              The note is stored on the asset so whoever picks it up knows what to fix.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={5}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="The lead answer is 90 words — cut it to 40–60 and put the price range first."
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangesOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const result = await teamRequestChangesAction({ assetId: asset.id, note });
                  if (result.ok) {
                    setChangesOpen(false);
                    setNote('');
                  }
                  return result;
                })
              }
            >
              Send back
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

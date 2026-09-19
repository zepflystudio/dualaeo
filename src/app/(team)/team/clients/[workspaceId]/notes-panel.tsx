'use client';

import { useTransition, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { addWorkspaceNoteAction } from '../../actions';

export type NoteRow = { id: string; body: string; author: string; createdAt: string };

export function NotesPanel({
  workspaceId,
  notes,
}: {
  workspaceId: string;
  notes: NoteRow[];
}) {
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const element = event.currentTarget;
    startTransition(async () => {
      const result = await addWorkspaceNoteAction({ workspaceId, body: form.get('body') });
      if (result.ok) {
        toast.success(result.message);
        element.reset();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Internal notes</CardTitle>
        <CardDescription>
          Context for whoever picks this account up next. Never shown to the client.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form onSubmit={onSubmit} className="space-y-3">
          <Textarea
            name="body"
            rows={3}
            required
            placeholder="Owner prefers calls after 5pm. Do not touch the homepage H1 — they wrote it."
          />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? 'Saving…' : 'Add note'}
          </Button>
        </form>

        {notes.length === 0 ? (
          <p className="text-muted-foreground text-sm">No notes yet.</p>
        ) : (
          <ul className="space-y-4">
            {notes.map((note) => (
              <li key={note.id} className="border-l-2 pl-4">
                <p className="text-sm whitespace-pre-line">{note.body}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {note.author} · {note.createdAt}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

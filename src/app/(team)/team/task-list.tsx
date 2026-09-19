'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { formatDuration, TASK_TYPE_LABEL, type SerializableTask } from '@/lib/team/task-types';
import {
  setTaskStatusAction,
  startTimerAction,
  stopTimerAction,
  toggleChecklistAction,
} from './actions';

const PRIORITY_VARIANT: Record<string, 'destructive' | 'default' | 'secondary'> = {
  URGENT: 'destructive',
  HIGH: 'default',
  NORMAL: 'secondary',
  LOW: 'secondary',
};

/** Ticks once a second so a running timer reads like a stopwatch. */
function useLiveSeconds(task: SerializableTask): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!task.runningSince) return;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [task.runningSince]);

  if (!task.runningSince) return task.timeSpentSec;
  return task.timeSpentSec + Math.max(0, Math.floor((now - Date.parse(task.runningSince)) / 1000));
}

function TaskRow({ task }: { task: SerializableTask }) {
  const [pending, startTransition] = useTransition();
  const seconds = useLiveSeconds(task);
  const running = Boolean(task.runningSince);

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  }

  return (
    <Card data-testid="task-row">
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={PRIORITY_VARIANT[task.priority] ?? 'secondary'}>
                {task.priority.toLowerCase()}
              </Badge>
              <Badge variant="secondary">{TASK_TYPE_LABEL[task.type]}</Badge>
              {task.overdue ? <Badge variant="destructive">overdue</Badge> : null}
            </div>
            <p className="mt-2 font-medium">{task.title}</p>
            <p className="text-muted-foreground mt-0.5 text-sm">
              <Link href={`/team/clients/${task.workspaceId}`} className="hover:underline">
                {task.workspaceName}
              </Link>
              {task.dueAt ? ` · due ${task.dueAt.slice(0, 10)}` : ''}
              {` · ${formatDuration(seconds)} logged`}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {task.assetId ? (
              <Button size="sm" render={<Link href={`/team/review/${task.assetId}`} />}>
                Open review
              </Button>
            ) : null}
            <Button
              size="sm"
              variant={running ? 'destructive' : 'outline'}
              disabled={pending}
              onClick={() =>
                run(() =>
                  running ? stopTimerAction({ taskId: task.id }) : startTimerAction({ taskId: task.id }),
                )
              }
            >
              {running ? `Stop · ${formatDuration(seconds)}` : 'Start timer'}
            </Button>
            {task.status !== 'DONE' ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => run(() => setTaskStatusAction({ taskId: task.id, status: 'DONE' }))}
              >
                Done
              </Button>
            ) : null}
          </div>
        </div>

        {task.checklist.length > 0 ? (
          <ul className="space-y-2 border-t pt-3">
            {task.checklist.map((item, index) => (
              <li key={`${item.label}-${index}`} className="flex items-start gap-2 text-sm">
                <Checkbox
                  id={`${task.id}-${index}`}
                  checked={item.done}
                  disabled={pending}
                  onCheckedChange={(checked: boolean) =>
                    run(() => toggleChecklistAction({ taskId: task.id, index, done: checked }))
                  }
                />
                <label
                  htmlFor={`${task.id}-${index}`}
                  className={item.done ? 'text-muted-foreground line-through' : ''}
                >
                  {item.label}
                </label>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function TaskList({ tasks, empty }: { tasks: SerializableTask[]; empty: string }) {
  if (tasks.length === 0) {
    return (
      <Card>
        <CardContent className="text-muted-foreground pt-6 text-sm">{empty}</CardContent>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {tasks.map((task) => (
        <TaskRow key={task.id} task={task} />
      ))}
    </div>
  );
}

'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getBoss } from '@/jobs/boss';
import { QUEUES, type QueueName } from '@/jobs/queues';
import { writeAuditLog } from '@/lib/audit';
import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { requireRole } from '@/lib/session';

export type OpsResult = { ok: boolean; message: string };

// ───────────────────────────────── emails ─────────────────────────────────

const resendSchema = z.object({ emailLogId: z.string().min(1) });

/**
 * Re-sends a logged email. We only keep the metadata, not the body, so this
 * sends a short pointer rather than pretending to reproduce the original.
 */
export async function resendEmailAction(input: unknown): Promise<OpsResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = resendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const log = await prisma.emailLog.findUnique({ where: { id: parsed.data.emailLogId } });
  if (!log) return { ok: false, message: 'Email not found.' };

  const { isKnownTemplate, renderPreview } = await import('@/lib/email');
  if (!isKnownTemplate(log.template)) {
    return { ok: false, message: `"${log.template}" is not a template we can re-render.` };
  }

  const rendered = await renderPreview(log.template, {
    workspaceId: log.workspaceId,
    recipient: log.to,
  });

  const result = await sendEmail({
    to: log.to,
    subject: log.subject || rendered.subject,
    html: rendered.html,
    text: rendered.text,
    template: log.template,
    workspaceId: log.workspaceId,
  });

  await writeAuditLog({
    actorId: admin.id,
    action: 'email.resend',
    entity: 'EmailLog',
    entityId: log.id,
    diff: { to: log.to, template: log.template, ok: result.ok },
  });

  revalidatePath('/admin/emails');
  return result.ok
    ? { ok: true, message: `Re-sent to ${log.to} via ${result.provider}.` }
    : { ok: false, message: result.error ?? 'Sending failed.' };
}

// ──────────────────────────────── webhooks ────────────────────────────────

const replaySchema = z.object({ webhookEventId: z.string().min(1) });

/**
 * Clears the processed marker and re-runs the stored payload through the same
 * handler the gateway would hit. Provisioning is idempotent, so a replay of an
 * event that partly succeeded cannot double-charge or double-create.
 */
export async function replayWebhookAction(input: unknown): Promise<OpsResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = replaySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Invalid request.' };

  const event = await prisma.webhookEvent.findUnique({ where: { id: parsed.data.webhookEventId } });
  if (!event) return { ok: false, message: 'Event not found.' };

  const { replayWebhookEvent } = await import('@/lib/payments/replay');
  const outcome = await replayWebhookEvent(event.id);

  await writeAuditLog({
    actorId: admin.id,
    action: 'webhook.replay',
    entity: 'WebhookEvent',
    entityId: event.id,
    diff: { provider: event.provider, type: event.type, handled: outcome.handled },
  });

  revalidatePath('/admin/webhooks');
  return { ok: outcome.handled, message: outcome.note };
}

// ────────────────────────────────── jobs ──────────────────────────────────

const queueSchema = z.object({
  queue: z.enum(Object.values(QUEUES) as [QueueName, ...QueueName[]]),
});

export async function retryFailedJobsAction(input: unknown): Promise<OpsResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = queueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Unknown queue.' };

  const boss = await getBoss();
  const count = await boss.redrive(parsed.data.queue).catch(() => null);

  await writeAuditLog({
    actorId: admin.id,
    action: 'jobs.retry_failed',
    entity: 'Queue',
    entityId: parsed.data.queue,
    diff: { retried: count },
  });

  revalidatePath('/admin/jobs');
  return count === null
    ? { ok: false, message: 'Could not retry — check the worker is running.' }
    : { ok: true, message: `Requeued failed jobs on ${parsed.data.queue}.` };
}

const pauseSchema = queueSchema.extend({ paused: z.boolean() });

export async function setQueuePausedAction(input: unknown): Promise<OpsResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = pauseSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Unknown queue.' };

  const { setQueuePaused } = await import('@/jobs/pause');
  try {
    await setQueuePaused(parsed.data.queue, parsed.data.paused);
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not change the queue.',
    };
  }

  await writeAuditLog({
    actorId: admin.id,
    action: parsed.data.paused ? 'jobs.pause' : 'jobs.resume',
    entity: 'Queue',
    entityId: parsed.data.queue,
    diff: {},
  });

  revalidatePath('/admin/jobs');
  return {
    ok: true,
    message: `${parsed.data.queue} ${parsed.data.paused ? 'paused' : 'resumed'}.`,
  };
}

const enqueueSchema = queueSchema.extend({ payload: z.string().max(4000).default('{}') });

/** Lets an admin kick off a cron job by hand without waiting for its schedule. */
export async function runQueueNowAction(input: unknown): Promise<OpsResult> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = enqueueSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: 'Unknown queue.' };

  let payload: object;
  try {
    payload = JSON.parse(parsed.data.payload) as object;
  } catch {
    return { ok: false, message: 'Payload must be valid JSON.' };
  }

  const boss = await getBoss();
  const id = await boss.send(parsed.data.queue, payload);

  await writeAuditLog({
    actorId: admin.id,
    action: 'jobs.run_now',
    entity: 'Queue',
    entityId: parsed.data.queue,
    diff: { jobId: id },
  });

  revalidatePath('/admin/jobs');
  return { ok: true, message: `Queued ${parsed.data.queue}.` };
}

'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { refundPayment } from '@/lib/payments/manage';
import { requireRole } from '@/lib/session';

const refundSchema = z.object({
  paymentId: z.string().min(1),
  amount: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? Number(value) : undefined))
    .pipe(z.number().positive().max(1_000_000).optional()),
  reason: z.string().trim().min(3, 'Give a reason for the refund.').max(200),
});

/** Revenue → payment → Refund, full or partial, with a reason (spec 13.3). Audit-logged in refundPayment. */
export async function refundPaymentAction(formData: FormData): Promise<void> {
  const admin = await requireRole(['SUPER_ADMIN']);
  const parsed = refundSchema.safeParse({
    paymentId: formData.get('paymentId'),
    amount: formData.get('amount') || undefined,
    reason: formData.get('reason'),
  });

  let notice: string;
  if (!parsed.success) {
    notice = parsed.error.issues[0]?.message ?? 'Check the refund.';
  } else {
    try {
      const { refundId } = await refundPayment({ ...parsed.data, actorId: admin.id });
      notice = `Refund ${refundId} issued.`;
    } catch (error) {
      notice = error instanceof Error ? error.message : 'The refund failed.';
    }
  }
  revalidatePath('/admin/revenue');
  redirect(`/admin/revenue?notice=${encodeURIComponent(notice)}`);
}

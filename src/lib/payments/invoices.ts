import { prisma } from '@/lib/db';
import { renderReportPdf, type PdfBlock } from '@/lib/pdf/report';
import { formatMoney } from '@/lib/plans';
import { getSiteSettings } from '@/lib/site-settings';
import { countryLabel } from '@/lib/business';

/**
 * Our own invoice for every payment (spec 13.3): seller from SiteSetting,
 * numbers sequential per financial year (April–March, in the site timezone).
 */

export type InvoiceLine = { description: string; amount: number; periodStart?: string | null; periodEnd?: string | null };
export type InvoiceBuyer = { name: string; email: string; domain: string; country: string };

/** "2026-27" for any date from 1 April 2026 to 31 March 2027. */
export function fiscalYearOf(date: Date, timeZone = 'Asia/Kolkata'): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' }).formatToParts(date);
  const year = Number(parts.find((part) => part.type === 'year')?.value);
  const month = Number(parts.find((part) => part.type === 'month')?.value);
  const start = month >= 4 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function formatInvoiceNumber(fiscalYear: string, sequence: number): string {
  return `INV-${fiscalYear}-${String(sequence).padStart(4, '0')}`;
}

/** Idempotent per payment. The number is taken inside the same transaction, so a failure leaves no gap. */
export async function issueInvoice(input: {
  paymentId: string;
  description: string;
  periodStart?: Date | null;
  periodEnd?: Date | null;
}) {
  const existing = await prisma.invoice.findUnique({ where: { paymentId: input.paymentId } });
  if (existing) return existing;

  const payment = await prisma.payment.findUniqueOrThrow({
    where: { id: input.paymentId },
    include: { workspace: { select: { name: true, domain: true, country: true } } },
  });
  const settings = await getSiteSettings().catch(() => null);
  const fiscalYear = fiscalYearOf(payment.createdAt, settings?.timezone ?? 'Asia/Kolkata');

  const buyer: InvoiceBuyer = {
    name: payment.workspace?.name ?? payment.email ?? '',
    email: payment.email ?? '',
    domain: payment.workspace?.domain ?? '',
    country: payment.workspace?.country ?? '',
  };
  const lines: InvoiceLine[] = [
    {
      description: input.description,
      amount: Number(payment.amount),
      periodStart: input.periodStart?.toISOString() ?? null,
      periodEnd: input.periodEnd?.toISOString() ?? null,
    },
  ];

  try {
    return await prisma.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ last: number }[]>`
        INSERT INTO "InvoiceSequence" ("fiscalYear", "last") VALUES (${fiscalYear}, 1)
        ON CONFLICT ("fiscalYear") DO UPDATE SET "last" = "InvoiceSequence"."last" + 1
        RETURNING "last"
      `;
      return tx.invoice.create({
        data: {
          workspaceId: payment.workspaceId,
          subscriptionId: payment.subscriptionId,
          paymentId: payment.id,
          provider: payment.provider,
          providerId: `inv_${payment.id}`,
          number: formatInvoiceNumber(fiscalYear, Number(row.last)),
          amount: payment.amount,
          currency: payment.currency.toUpperCase(),
          status: 'PAID',
          buyer,
          lines,
          periodStart: input.periodStart ?? null,
          periodEnd: input.periodEnd ?? null,
        },
      });
    });
  } catch (error) {
    // A concurrent delivery of the same webhook won the race; theirs is the invoice.
    const raced = await prisma.invoice.findUnique({ where: { paymentId: input.paymentId } });
    if (raced) return raced;
    throw error;
  }
}

export async function renderInvoicePdf(invoiceId: string): Promise<Uint8Array> {
  const invoice = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  const settings = await getSiteSettings();
  const buyer = invoice.buyer as InvoiceBuyer;
  const lines = (Array.isArray(invoice.lines) ? invoice.lines : []) as InvoiceLine[];
  const currency = invoice.currency.toUpperCase();

  const blocks: PdfBlock[] = [
    { kind: 'title', text: `Invoice ${invoice.number ?? invoice.id}` },
    { kind: 'subtitle', text: `Issued ${invoice.createdAt.toISOString().slice(0, 10)} · ${invoice.status.toLowerCase()}` },
    { kind: 'heading', text: 'From' },
    { kind: 'paragraph', text: settings.legalEntity || settings.brandName },
    ...(settings.address ? [{ kind: 'paragraph' as const, text: settings.address }] : []),
    ...(settings.taxId ? [{ kind: 'kv' as const, label: 'Tax ID', value: settings.taxId }] : []),
    { kind: 'kv', label: 'Email', value: settings.supportEmail },
    { kind: 'heading', text: 'Billed to' },
    { kind: 'paragraph', text: buyer.name || buyer.email },
    ...(buyer.domain ? [{ kind: 'kv' as const, label: 'Website', value: buyer.domain }] : []),
    ...(buyer.email ? [{ kind: 'kv' as const, label: 'Email', value: buyer.email }] : []),
    ...(buyer.country ? [{ kind: 'kv' as const, label: 'Country', value: countryLabel(buyer.country) }] : []),
    { kind: 'heading', text: 'Items' },
    ...lines.flatMap((line) => [
      { kind: 'kv' as const, label: line.description, value: formatMoney(line.amount, currency) },
      ...(line.periodStart && line.periodEnd
        ? [{ kind: 'bullet' as const, text: `Service period ${line.periodStart.slice(0, 10)} to ${line.periodEnd.slice(0, 10)}` }]
        : []),
    ]),
    { kind: 'spacer' },
    { kind: 'kv', label: 'Total', value: formatMoney(Number(invoice.amount), currency) },
    ...(settings.invoiceNote ? [{ kind: 'spacer' as const }, { kind: 'paragraph' as const, text: settings.invoiceNote }] : []),
  ];

  return renderReportPdf({ blocks, footer: `${settings.brandName} · ${invoice.number ?? invoice.id}` });
}

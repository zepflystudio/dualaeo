import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { renderInvoicePdf } from '@/lib/payments/invoices';
import { ForbiddenError, UnauthorizedError, withWorkspace } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

/** Our own invoice PDF; tenant-checked through withWorkspace. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ invoiceId: string }> },
): Promise<NextResponse> {
  const { invoiceId } = await params;
  const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId }, select: { id: true, workspaceId: true, number: true } });
  if (!invoice?.workspaceId) return NextResponse.json({ error: 'Not found.' }, { status: 404 });

  try {
    const pdf = await withWorkspace(invoice.workspaceId, () => renderInvoicePdf(invoice.id));
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `inline; filename="${invoice.number ?? invoice.id}.pdf"`,
        'cache-control': 'private, no-store',
      },
    });
  } catch (error) {
    if (error instanceof UnauthorizedError) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
    if (error instanceof ForbiddenError) return NextResponse.json({ error: 'Forbidden.' }, { status: 403 });
    throw error;
  }
}

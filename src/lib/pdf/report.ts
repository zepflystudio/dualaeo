import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

export type PdfBlock =
  | { kind: 'title'; text: string }
  | { kind: 'subtitle'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'kv'; label: string; value: string }
  | { kind: 'score'; score: number; label: string }
  | { kind: 'spacer' };

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 56;
const LINE = 14;

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
  footer: string;
};

function newPage(ctx: Ctx): void {
  ctx.page = ctx.doc.addPage([PAGE.width, PAGE.height]);
  ctx.y = PAGE.height - MARGIN;
  drawFooter(ctx);
}

function drawFooter(ctx: Ctx): void {
  ctx.page.drawText(ctx.footer, {
    x: MARGIN,
    y: 28,
    size: 8,
    font: ctx.regular,
    color: rgb(0.55, 0.55, 0.58),
  });
}

function ensureSpace(ctx: Ctx, needed: number): void {
  if (ctx.y - needed < MARGIN + 30) newPage(ctx);
}

/** pdf-lib has no text wrapping, so measure and break by hand. */
function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

/** WinAnsi (pdf-lib's standard fonts) cannot encode smart quotes or dashes. */
function toWinAnsi(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[·•]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function drawLines(
  ctx: Ctx,
  text: string,
  options: { size: number; font: PDFFont; indent?: number; color?: ReturnType<typeof rgb> },
): void {
  const indent = options.indent ?? 0;
  const maxWidth = PAGE.width - MARGIN * 2 - indent;
  for (const line of wrap(toWinAnsi(text), options.font, options.size, maxWidth)) {
    ensureSpace(ctx, options.size + 4);
    ctx.page.drawText(line, {
      x: MARGIN + indent,
      y: ctx.y,
      size: options.size,
      font: options.font,
      color: options.color ?? rgb(0.15, 0.15, 0.17),
    });
    ctx.y -= options.size + 4;
  }
}

/**
 * Renders a small block language to PDF. Shared by the free-check report, the
 * full audit and the monthly report so they stay visually consistent.
 */
export async function renderReportPdf(input: {
  blocks: PdfBlock[];
  footer: string;
}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const ctx: Ctx = {
    doc,
    page: doc.addPage([PAGE.width, PAGE.height]),
    y: PAGE.height - MARGIN,
    regular,
    bold,
    footer: toWinAnsi(input.footer),
  };
  drawFooter(ctx);

  for (const block of input.blocks) {
    switch (block.kind) {
      case 'title':
        ctx.y -= 6;
        drawLines(ctx, block.text, { size: 22, font: bold });
        ctx.y -= 6;
        break;
      case 'subtitle':
        drawLines(ctx, block.text, { size: 11, font: regular, color: rgb(0.45, 0.45, 0.5) });
        ctx.y -= 10;
        break;
      case 'heading':
        ctx.y -= 12;
        ensureSpace(ctx, 40);
        drawLines(ctx, block.text, { size: 14, font: bold });
        ctx.y -= 4;
        break;
      case 'paragraph':
        drawLines(ctx, block.text, { size: 10, font: regular, color: rgb(0.3, 0.3, 0.34) });
        ctx.y -= 6;
        break;
      case 'bullet':
        drawLines(ctx, `- ${block.text}`, {
          size: 10,
          font: regular,
          indent: 12,
          color: rgb(0.3, 0.3, 0.34),
        });
        break;
      case 'kv':
        ensureSpace(ctx, LINE);
        ctx.page.drawText(toWinAnsi(block.label), {
          x: MARGIN,
          y: ctx.y,
          size: 10,
          font: bold,
        });
        ctx.page.drawText(toWinAnsi(block.value), {
          x: MARGIN + 170,
          y: ctx.y,
          size: 10,
          font: regular,
          color: rgb(0.3, 0.3, 0.34),
        });
        ctx.y -= LINE;
        break;
      case 'score': {
        ensureSpace(ctx, 70);
        const width = (PAGE.width - MARGIN * 2) * (Math.max(0, Math.min(100, block.score)) / 100);
        ctx.page.drawText(`${block.score}/100`, {
          x: MARGIN,
          y: ctx.y - 24,
          size: 32,
          font: bold,
        });
        ctx.page.drawText(toWinAnsi(block.label), {
          x: MARGIN + 110,
          y: ctx.y - 16,
          size: 11,
          font: regular,
          color: rgb(0.45, 0.45, 0.5),
        });
        ctx.page.drawRectangle({
          x: MARGIN,
          y: ctx.y - 44,
          width: PAGE.width - MARGIN * 2,
          height: 6,
          color: rgb(0.9, 0.9, 0.92),
        });
        ctx.page.drawRectangle({
          x: MARGIN,
          y: ctx.y - 44,
          width,
          height: 6,
          color: rgb(0.2, 0.36, 0.72),
        });
        ctx.y -= 64;
        break;
      }
      case 'spacer':
        ctx.y -= 10;
        break;
    }
  }

  return doc.save();
}

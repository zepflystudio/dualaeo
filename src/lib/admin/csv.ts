/** Minimal RFC 4180 CSV writer — quotes anything that needs it. */
export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  if (rows.length === 0) return (columns ?? []).join(',') + '\n';
  const keys = columns ?? Object.keys(rows[0]);
  const lines = [keys.map(escapeCell).join(',')];

  for (const row of rows) {
    lines.push(keys.map((key) => escapeCell(row[key])).join(','));
  }
  return lines.join('\n') + '\n';
}

function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text =
    value instanceof Date
      ? value.toISOString()
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);

  // A leading =, +, - or @ makes spreadsheets treat the cell as a formula.
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

export function csvResponse(filename: string, csv: string): Response {
  return new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
    },
  });
}

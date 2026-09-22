import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type LintFinding = { rule: string; msg: string };
export type LintReport = {
  score: number;
  pass: boolean;
  words: number;
  errors: LintFinding[];
  warns: LintFinding[];
  ran: boolean;
};

const SCRIPT = path.join(process.cwd(), 'scripts', 'content-lint.mjs');

/**
 * Lints a draft with the very same script the content gate runs
 * (`scripts/content-lint.mjs`), so in-app drafts and committed pages are held
 * to identical rules. Never weaken this by reimplementing the checks here.
 */
export async function lintMarkdown(source: string, options: { strict?: boolean } = {}): Promise<LintReport> {
  const file = path.join(os.tmpdir(), `aeo-lint-${randomUUID()}.md`);
  try {
    await fs.writeFile(file, source, 'utf8');
    const args = [SCRIPT, file, '--json'];
    if (options.strict !== false) args.push('--strict');
    let stdout = '';
    try {
      ({ stdout } = await run(process.execPath, args, { maxBuffer: 4_000_000 }));
    } catch (error) {
      // Exit code 1 just means the file failed; the JSON is still on stdout.
      const failure = error as { stdout?: string; code?: number };
      if (!failure.stdout) throw error;
      stdout = failure.stdout;
    }
    const parsed = JSON.parse(stdout) as {
      results: { score: number; pass: boolean; words: number; errors: LintFinding[]; warns: LintFinding[] }[];
    };
    const result = parsed.results[0];
    return {
      score: result?.score ?? 0,
      pass: result?.pass ?? false,
      words: result?.words ?? 0,
      errors: result?.errors ?? [],
      warns: result?.warns ?? [],
      ran: true,
    };
  } catch {
    return { score: 0, pass: false, words: 0, errors: [], warns: [], ran: false };
  } finally {
    await fs.rm(file, { force: true });
  }
}

/** Frontmatter + body as one document, the shape the linter expects. */
export function toLintDocument(fields: Record<string, unknown>, bodyMd: string): string {
  const lines: string[] = ['---'];
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) {
      if (value.length === 0) continue;
      if (typeof value[0] === 'object') {
        lines.push(`${key}:`);
        for (const item of value as Record<string, string>[]) {
          const entries = Object.entries(item);
          if (entries.length === 0) continue;
          lines.push(`  - ${entries[0][0]}: ${JSON.stringify(entries[0][1] ?? '')}`);
          for (const [innerKey, innerValue] of entries.slice(1)) {
            lines.push(`    ${innerKey}: ${JSON.stringify(innerValue ?? '')}`);
          }
        }
      } else {
        lines.push(`${key}: [${(value as string[]).join(', ')}]`);
      }
      continue;
    }
    const text = String(value);
    lines.push(`${key}: ${/[:#]/.test(text) ? JSON.stringify(text) : text}`);
  }
  lines.push('---', '');
  return `${lines.join('\n')}${bodyMd}`;
}

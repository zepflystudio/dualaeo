/**
 * Frontmatter parser for `content/<type>/<slug>.md` (WRITING_RULES §6): a YAML
 * subset with one-line values, quoted strings, inline `[a, b]` or `- item`
 * arrays, and lists of maps (faq, sources). Dependency-free on purpose.
 */

export type FrontValue = string | boolean | null | string[] | Record<string, string>[];
export type Frontmatter = Record<string, FrontValue>;

function unquote(value: string): string {
  const trimmed = value.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

function scalar(raw: string): FrontValue {
  const value = raw.trim();
  if (value === '') return null;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (value.startsWith('[') && value.endsWith(']')) {
    const inner = value.slice(1, -1).trim();
    return inner ? inner.split(',').map((item) => unquote(item)).filter(Boolean) : [];
  }
  return unquote(value);
}

/** Splits "key: value" at the first colon that is not inside quotes. */
function splitKey(line: string): [string, string] | null {
  const match = line.match(/^([A-Za-z_][\w-]*)\s*:(.*)$/);
  return match ? [match[1], match[2]] : null;
}

export function parseFrontmatter(source: string): { data: Frontmatter; body: string } {
  const text = source.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  if (!text.startsWith('---\n')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end === -1) return { data: {}, body: text };
  const block = text.slice(4, end);
  const body = text.slice(end + 4).replace(/^\n/, '');

  const data: Frontmatter = {};
  const lines = block.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    const pair = splitKey(line);
    if (!pair) {
      i += 1;
      continue;
    }
    const [key, rest] = pair;
    if (rest.trim() !== '') {
      data[key] = scalar(rest);
      i += 1;
      continue;
    }

    // Block value: `- item` lines, or `- k: v` maps with indented continuation keys.
    i += 1;
    const items: string[] = [];
    const maps: Record<string, string>[] = [];
    while (i < lines.length && (/^\s+/.test(lines[i]) || lines[i].startsWith('- ')) && !splitKey(lines[i])) {
      const current = lines[i].trim();
      if (current.startsWith('- ')) {
        const item = current.slice(2);
        const itemPair = splitKey(item);
        if (itemPair) {
          maps.push({ [itemPair[0]]: unquote(itemPair[1]) });
        } else {
          items.push(unquote(item));
        }
      } else {
        const continuation = splitKey(current);
        if (continuation && maps.length) maps[maps.length - 1][continuation[0]] = unquote(continuation[1]);
      }
      i += 1;
    }
    data[key] = maps.length ? maps : items.length ? items : null;
  }
  return { data, body };
}

export function asString(value: FrontValue | undefined): string {
  return typeof value === 'string' ? value : '';
}

export function asStringArray(value: FrontValue | undefined): string[] {
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'string' ? item : '')).filter(Boolean);
  if (typeof value === 'string' && value) return [value];
  return [];
}

export function asMaps(value: FrontValue | undefined): Record<string, string>[] {
  return Array.isArray(value) ? value.filter((item): item is Record<string, string> => typeof item === 'object' && item !== null) : [];
}

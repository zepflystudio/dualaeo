#!/usr/bin/env node
// content-lint.mjs — flags text that reads machine-written or breaks our content rules.
// No dependencies. Usage:
//   node scripts/content-lint.mjs <file-or-dir> [...more] [--strict] [--json] [--similarity]
// Exit code 1 if any file fails (in --strict: any error or score < 85).
// Rules: docs/content/WRITING_RULES.md · phrases: docs/content/banned-phrases.txt

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const STRICT = args.includes('--strict');
const JSON_OUT = args.includes('--json');
const SIMILARITY = args.includes('--similarity') || STRICT;
const targets = args.filter((a) => !a.startsWith('--'));
if (!targets.length) {
  console.error('usage: node scripts/content-lint.mjs <file-or-dir> [--strict] [--json] [--similarity]');
  process.exit(2);
}

// ---------- config ----------
const MIN_WORDS = { HOME: 700, CORE: 400, SERVICE: 900, TOOL: 600, INDUSTRY: 1100, COUNTRY: 900, CITY: 500, INDUSTRY_CITY: 500, GUIDE: 1400, BLOG: 1000, ALTERNATIVE: 900, REPORT: 600, HUB: 150, LEGAL: 400 };
const NEEDS_CHECKER = new Set(['HOME', 'CORE', 'SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT']);
const NEEDS_FAQ = new Set(['SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE']);
const NEEDS_LINKS = new Set(['SERVICE', 'TOOL', 'INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'GUIDE', 'BLOG', 'ALTERNATIVE', 'REPORT']);
const STYLE_EXEMPT = new Set(['LEGAL', 'HUB']);
const SIMILARITY_TYPES = new Set(['INDUSTRY', 'COUNTRY', 'CITY', 'INDUSTRY_CITY', 'TOOL', 'ALTERNATIVE']);
const REQUIRED_FM = ['type', 'slug', 'path', 'status', 'metaTitle', 'metaDescription', 'h1', 'primaryKeyword'];
const TRANSITIONS = /^(additionally|moreover|furthermore|ultimately|notably|importantly|consequently|overall|in addition|that said|in fact)\b/i;
const NEGATION = /\b(not|never|no|don't|doesn't|can't|cannot|won't|nobody|nothing)\b/i;
const NEGATABLE = new Set(['guarantee', 'guaranteed', 'guaranteed ranking', '#1 on chatgpt', 'number one on chatgpt']);

// ---------- phrases ----------
function loadPhrases() {
  const file = path.join(ROOT, 'docs/content/banned-phrases.txt');
  const out = { error: [], warn: [] };
  if (!fs.existsSync(file)) return out;
  let bucket = 'error';
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line === '[error]') { bucket = 'error'; continue; }
    if (line === '[warn]') { bucket = 'warn'; continue; }
    out[bucket].push(line.toLowerCase());
  }
  return out;
}
const PHRASES = loadPhrases();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const phraseRe = (p) => new RegExp(`(^|[^a-z0-9#])${esc(p).replace(/'/g, "['’]")}(?=$|[^a-z0-9])`, 'gi');

// ---------- tiny YAML-subset frontmatter parser ----------
function unquote(v) {
  v = v.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  return v;
}
function scalar(v) {
  v = v.trim();
  if (v === '') return '';
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    return inner ? inner.split(',').map((x) => unquote(x)).filter(Boolean) : [];
  }
  if (v === 'true') return true;
  if (v === 'false') return false;
  return unquote(v);
}
function parseFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { fm: null, body: text };
  const fm = {};
  const lines = m[1].split(/\r?\n/);
  let key = null;
  let item = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const top = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (top && !line.startsWith(' ')) {
      key = top[1];
      item = null;
      fm[key] = top[2].trim() === '' ? '' : scalar(top[2]);
      continue;
    }
    const li = line.match(/^\s*-\s+(.*)$/);
    if (li && key) {
      if (!Array.isArray(fm[key])) fm[key] = [];
      const kv = li[1].match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
      if (kv) { item = { [kv[1]]: scalar(kv[2]) }; fm[key].push(item); }
      else { item = null; fm[key].push(scalar(li[1])); }
      continue;
    }
    const nested = line.match(/^\s+([A-Za-z_][\w-]*):\s*(.*)$/);
    if (nested && item) { item[nested[1]] = scalar(nested[2]); continue; }
  }
  return { fm, body: m[2] };
}

// ---------- text helpers ----------
function proseOf(body) {
  return body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' code ')
    .replace(/\[\[[^\]]+\]\]/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ');
}
const words = (s) => (s.match(/[A-Za-z0-9][A-Za-z0-9'’.-]*/g) || []);
function paragraphs(body) {
  return proseOf(body)
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !/^#{1,6}\s/.test(p) && !/^\s*([-*+]|\d+\.)\s/.test(p) && !/^\|/.test(p) && !/^>/.test(p));
}
function sentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z"“(\[])/)
    .map((s) => s.trim())
    .filter((s) => words(s).length >= 2);
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const stdev = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

// ---------- lint one file ----------
function lintFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const { fm, body } = parseFrontmatter(raw);
  const errors = [];
  const warns = [];
  const E = (rule, msg) => errors.push({ rule, msg });
  const W = (rule, msg) => warns.push({ rule, msg });

  if (!fm) { E('frontmatter', 'missing frontmatter block'); return finish(); }
  const type = String(fm.type || '').toUpperCase();
  for (const k of REQUIRED_FM) if (fm[k] === undefined || fm[k] === '') E('frontmatter', `missing "${k}"`);
  if (type && !(type in MIN_WORDS)) E('frontmatter', `unknown type "${type}"`);
  const status = String(fm.status || '').toUpperCase();
  const exempt = STYLE_EXEMPT.has(type);

  // meta
  const mt = String(fm.metaTitle || '');
  const md = String(fm.metaDescription || '');
  if (mt && mt.length > 60) E('meta', `metaTitle ${mt.length} chars (max 60)`);
  if (md && (md.length < 120 || md.length > 158)) E('meta', `metaDescription ${md.length} chars (120–158)`);
  if (/^#\s/m.test(body)) E('structure', 'body contains an H1 (#). The H1 comes from frontmatter.');

  const prose = proseOf(body);
  const allWords = words(prose);
  const wc = allWords.length;
  if (type in MIN_WORDS && wc < MIN_WORDS[type]) E('length', `${wc} words, ${type} needs ≥ ${MIN_WORDS[type]}`);

  // keyword placement
  const kw = String(fm.primaryKeyword || '').toLowerCase();
  if (kw && !exempt) {
    const inTitle = mt.toLowerCase().includes(kw) || String(fm.h1 || '').toLowerCase().includes(kw);
    if (!inTitle) W('keyword', 'primaryKeyword not in metaTitle or h1');
    const first100 = allWords.slice(0, 100).join(' ').toLowerCase();
    const kwWords = kw.split(/\s+/).filter((w) => w.length > 3);
    const hits = kwWords.filter((w) => first100.includes(w)).length;
    if (kwWords.length && hits / kwWords.length < 0.6) W('keyword', 'primary keyword (or most of its words) missing from first 100 words');
  }

  const paras = paragraphs(body);
  // answer-first lead
  if (!exempt && paras.length) {
    const lead = words(paras[0]).length;
    if (lead < 25 || lead > 70) E('answer-first', `first paragraph is ${lead} words (needs 25–70, answer the question directly)`);
  }

  // shortcodes / links / faq
  if (NEEDS_CHECKER.has(type) && !body.includes('[[checker]]')) E('cta', 'missing [[checker]] shortcode');
  const internalLinks = (body.match(/\]\(\/[^)\s]*\)/g) || []).length + (Array.isArray(fm.related) ? fm.related.length : 0);
  if (NEEDS_LINKS.has(type) && internalLinks < 3) E('links', `only ${internalLinks} internal links (need ≥ 3)`);
  const faq = Array.isArray(fm.faq) ? fm.faq : [];
  if (NEEDS_FAQ.has(type) && (faq.length < 4 || faq.length > 8)) E('faq', `${faq.length} FAQ items (need 4–8)`);
  for (const f of faq) if (!f || typeof f !== 'object' || !f.q || !f.a) E('faq', 'FAQ item needs q and a');

  // verify markers
  const verify = (raw.match(/\[VERIFY:/g) || []).length;
  if (verify && status !== 'NEEDS_REVIEW') E('honesty', `${verify} [VERIFY:] markers but status is ${status || 'empty'} (must be NEEDS_REVIEW)`);

  // unsourced numbers
  const sources = Array.isArray(fm.sources) ? fm.sources : [];
  const statRe = /\b\d+(\.\d+)?\s?%|\b\d+(\.\d+)?x\b|\b\d+\s+times\s+(more|less|higher|lower)\b/gi;
  const faqText = faq.map((f) => `${f.q || ''} ${f.a || ''}`).join(' ');
  const statText = `${prose}\n${faqText}`;
  const stats = statText.match(statRe) || [];
  if (stats.length && !sources.length && !/illustrative/i.test(statText) && !exempt) E('honesty', `numbers/percentages without sources: ${[...new Set(stats)].slice(0, 5).join(', ')}`);

  // phrases (prose + faq + meta)
  const scan = `${prose}\n${faqText}\n${mt}\n${md}`.toLowerCase();
  for (const [bucket, list] of [['error', PHRASES.error], ['warn', PHRASES.warn]]) {
    for (const p of list) {
      const re = phraseRe(p);
      let m;
      let count = 0;
      while ((m = re.exec(scan))) {
        if (NEGATABLE.has(p)) {
          const before = scan.slice(Math.max(0, m.index - 40), m.index);
          if (NEGATION.test(before)) continue;
        }
        count++;
      }
      if (!count) continue;
      if (bucket === 'error' && !exempt) E('phrase', `"${p}" ×${count}`);
      else if (bucket === 'error' && exempt && NEGATABLE.has(p)) E('phrase', `"${p}" ×${count}`);
      else if (!exempt) W('phrase', `"${p}" ×${count}`);
    }
  }

  if (!exempt) {
    // AI sentence patterns
    const patterns = [
      [/\b(it'?s|this is|that'?s|isn'?t|is not|aren'?t)\s+(not\s+)?(just|only|merely|simply)?\s*(about\s+)?[^.;:!?—-]{1,50}?[—–;,-]+\s*(it'?s|this is|that'?s|they'?re)\s+(about\s+)?/gi, 'set-up/twist pattern ("not X — it\'s Y")'],
      [/\bnot\s+(just|only|merely)\b[^.]{1,80}\bbut\b/gi, '"not just X but Y" pattern'],
      [/\bisn'?t\s+a\s+\w+[;,—-]\s*it'?s\s+a\b/gi, '"isn\'t a luxury; it\'s a necessity" pattern'],
      [/(^|\n)\s*(imagine|picture)\b/gi, 'hype opener (Imagine/Picture)'],
      [/\bready to\b[^.?]{0,60}\?/gi, '"Ready to…?" CTA cliché'],
    ];
    for (const [re, label] of patterns) {
      const n = (prose.match(re) || []).length;
      if (n) E('pattern', `${label} ×${n}`);
    }

    // transitions at sentence start
    const allSent = sentences(paras.join('\n\n'));
    const trans = allSent.filter((s) => TRANSITIONS.test(s)).length;
    if (trans > 1) E('transitions', `${trans} sentences start with Moreover/Additionally/etc. (max 1)`);

    // sentence rhythm
    const lens = allSent.map((s) => words(s).length);
    if (lens.length >= 8) {
      const avg = mean(lens);
      const sd = stdev(lens);
      if (avg > 22) E('rhythm', `average sentence ${avg.toFixed(1)} words (max 22)`);
      if (sd < 5) E('rhythm', `sentence length too uniform (stdev ${sd.toFixed(1)}, need ≥ 5)`);
      let run = 1;
      let maxRun = 1;
      for (let i = 1; i < lens.length; i++) {
        run = Math.abs(lens[i] - lens[i - 1]) <= 3 ? run + 1 : 1;
        maxRun = Math.max(maxRun, run);
      }
      if (maxRun >= 5) W('rhythm', `${maxRun} sentences in a row with near-identical length`);
      const short = lens.filter((l) => l <= 8).length;
      if (short / lens.length < 0.1) W('rhythm', 'almost no short sentences (≤ 8 words)');
    }

    // paragraphs
    for (const p of paras) {
      const n = words(p).length;
      if (n > 90) E('paragraph', `paragraph of ${n} words (max 90): "${p.slice(0, 60)}…"`);
    }

    // punctuation
    const dashes = (body.match(/—|\s--\s|\s–\s/g) || []).length;
    const maxDashes = Math.max(1, Math.floor(wc / 250));
    if (dashes > maxDashes) E('punctuation', `${dashes} em dashes (max ${maxDashes} for ${wc} words)`);
    const excl = (prose.match(/!(?!\[)/g) || []).length;
    if (excl > 0) E('punctuation', `${excl} exclamation marks`);
    if (/\p{Extended_Pictographic}/u.test(prose)) E('punctuation', 'emoji found');

    // rhetorical questions in body
    const q = allSent.filter((s) => s.endsWith('?')).length;
    if (q > Math.max(2, Math.floor(wc / 500))) W('questions', `${q} rhetorical questions in body (move to FAQ)`);

    // triplets "a, b, and c"
    const trip = (prose.match(/\b\w+(?:\s\w+)?,\s\w+(?:\s\w+)?,?\s(?:and|or)\s\w+/g) || []).length;
    if (trip > Math.max(2, Math.floor(wc / 300))) W('triplets', `${trip} "A, B, and C" lists (vary your rhythm)`);

    // headings
    const heads = [...body.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].trim());
    const titleCase = heads.filter((h) => {
      const w = h.split(/\s+/).filter((x) => x.length > 3);
      return w.length >= 3 && w.filter((x) => /^[A-Z]/.test(x)).length / w.length > 0.8;
    }).length;
    if (heads.length && titleCase / heads.length > 0.5) W('headings', 'most headings are Title Case (use sentence case)');
    const colonHeads = heads.filter((h) => h.includes(':')).length;
    if (heads.length >= 4 && colonHeads / heads.length > 0.3) W('headings', 'too many "X: Y" headings');

    // bold-label bullets
    const boldBullets = (body.match(/^\s*[-*]\s+\*\*[^*]+\*\*:?/gm) || []).length;
    if (boldBullets > 4) W('formatting', `${boldBullets} bold-label bullets`);

    // repeated 4-grams
    const lw = allWords.map((w) => w.toLowerCase());
    const counts = new Map();
    const kwSet = new Set(kw.split(/\s+/));
    for (let i = 0; i + 4 <= lw.length; i++) {
      const g = lw.slice(i, i + 4);
      if (g.every((w) => kwSet.has(w) || w.length <= 3)) continue;
      const key = g.join(' ');
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const reps = [...counts.entries()].filter(([k, n]) => n > 3 && !kw.includes(k));
    if (reps.length) W('repetition', `repeated phrases: ${reps.slice(0, 3).map(([k, n]) => `"${k}" ×${n}`).join(', ')}`);
  }

  return finish();

  function finish() {
    const score = Math.max(0, 100 - errors.length * 10 - warns.length * 3);
    const pass = STRICT ? errors.length === 0 && score >= 85 : errors.length === 0;
    return { file: path.relative(process.cwd(), file), type: fm?.type, words: fm ? words(proseOf(body)).length : 0, score, pass, errors, warns, _body: proseOf(body), _type: String(fm?.type || '').toUpperCase() };
  }
}

// ---------- similarity across pages of the same type ----------
function shingles(text, n = 5) {
  const w = words(text).map((x) => x.toLowerCase());
  const s = new Set();
  for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(' '));
  return s;
}
function jaccard(a, b) {
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter || 1);
}

// ---------- run ----------
function collect(p) {
  const abs = path.resolve(p);
  if (!fs.existsSync(abs)) { console.error(`not found: ${p}`); process.exit(2); }
  if (fs.statSync(abs).isDirectory()) return fs.readdirSync(abs).flatMap((f) => collect(path.join(abs, f)));
  return /\.mdx?$/.test(abs) ? [abs] : [];
}
const files = targets.flatMap(collect);
const results = files.map(lintFile);

if (SIMILARITY) {
  const byType = new Map();
  for (const r of results) if (SIMILARITY_TYPES.has(r._type)) (byType.get(r._type) || byType.set(r._type, []).get(r._type)).push(r);
  for (const group of byType.values()) {
    const sh = group.map((r) => shingles(r._body));
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const sim = jaccard(sh[i], sh[j]);
        if (sim > 0.3) {
          for (const r of [group[i], group[j]]) {
            r.errors.push({ rule: 'similarity', msg: `${Math.round(sim * 100)}% overlap with ${r === group[i] ? group[j].file : group[i].file} (max 30%) — rewrite, don't template` });
            r.score = Math.max(0, r.score - 10);
            r.pass = false;
          }
        }
      }
    }
  }
}

for (const r of results) { delete r._body; delete r._type; }
if (JSON_OUT) {
  console.log(JSON.stringify({ files: results.length, failed: results.filter((r) => !r.pass).length, results }, null, 2));
} else {
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.score.toString().padStart(3)}  ${r.file}  (${r.type || '?'}, ${r.words} words)`);
    for (const e of r.errors) console.log(`   ✖ [${e.rule}] ${e.msg}`);
    for (const w of r.warns) console.log(`   · [${w.rule}] ${w.msg}`);
  }
  const failed = results.filter((r) => !r.pass).length;
  console.log(`\n${results.length} file(s), ${failed} failed${STRICT ? ' (strict)' : ''}.`);
}
process.exit(results.some((r) => !r.pass) ? 1 : 0);

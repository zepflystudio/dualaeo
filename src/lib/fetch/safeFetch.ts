import { lookup as dnsLookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import type { LookupFunction } from 'node:net';
import zlib from 'node:zlib';

/**
 * SSRF-safe fetch for every user-supplied URL (spec 12.3): free check, tools,
 * site audit. http/https on ports 80/443 only; DNS is resolved once, every
 * address is checked against private ranges, and the connection is pinned to
 * the checked address (no rebinding). Redirects are followed by hand (max 5)
 * and re-checked on every hop. 10 s timeout, 2 MB cap on the *decoded* body
 * (so a gzip bomb stops at 2 MB), 24 h cache per URL.
 */

export class SafeFetchError extends Error {
  constructor(
    message: string,
    readonly code: 'SCHEME' | 'PORT' | 'PRIVATE_ADDRESS' | 'DNS' | 'TOO_MANY_REDIRECTS' | 'TOO_LARGE' | 'TIMEOUT' | 'ROBOTS' | 'NETWORK',
  ) {
    super(message);
    this.name = 'SafeFetchError';
  }
}

export type SafeFetchOptions = {
  method?: 'GET' | 'HEAD';
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Cache the response for 24 h (GET only). */
  cache?: boolean;
  /** Check robots.txt for our own bot before fetching a page. */
  respectRobots?: boolean;
  userAgent?: string;
  // Test seams: production never overrides these.
  allowedPorts?: number[];
  resolveHost?: (host: string) => Promise<string[]>;
  isBlockedIp?: (ip: string) => boolean;
};

export type SafeResponse = {
  url: string;
  status: number;
  ok: boolean;
  headers: Headers;
  body: string;
  redirects: number;
};

const DEFAULT_TIMEOUT = 10_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const CACHE_TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; response: SafeResponse }>();

let defaultUserAgent = 'BrandStudio360Bot/1.0 (+https://brandstudio360.com/bot)';
/** Set once at boot from SiteSetting (brand + domain). */
export function setBotUserAgent(brand: string, domain: string): void {
  defaultUserAgent = `${brand.replace(/\s+/g, '')}Bot/1.0 (+https://${domain.replace(/^https?:\/\//, '')}/bot)`;
}
export function botUserAgent(): string {
  return defaultUserAgent;
}

function ipv4ToInt(ip: string): number {
  return ip.split('.').reduce((acc, part) => (acc << 8) + Number(part), 0) >>> 0;
}

function inV4(ip: string, cidr: string): boolean {
  const [base, bits] = cidr.split('/');
  const mask = Number(bits) === 0 ? 0 : (~0 << (32 - Number(bits))) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const V4_BLOCKED = [
  '0.0.0.0/8',
  '10.0.0.0/8',
  '100.64.0.0/10', // carrier-grade NAT
  '127.0.0.0/8',
  '169.254.0.0/16', // link-local, incl. cloud metadata 169.254.169.254
  '172.16.0.0/12',
  '192.0.0.0/24',
  '192.0.2.0/24',
  '192.168.0.0/16',
  '198.18.0.0/15',
  '198.51.100.0/24',
  '203.0.113.0/24',
  '224.0.0.0/4', // multicast
  '240.0.0.0/4', // reserved + broadcast
];

/** True for any address a server-side fetch must never reach. */
export function isPrivateAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return V4_BLOCKED.some((cidr) => inV4(ip, cidr));
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    // IPv4-mapped (::ffff:10.0.0.1) and NAT64 well-known prefix.
    const mapped = lower.match(/^(?:::ffff:|64:ff9b::)(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const first = parseInt(lower.split(':')[0] || '0', 16);
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if ((first & 0xff00) === 0xff00) return true; // multicast
    return false;
  }
  return true;
}

async function defaultResolve(host: string): Promise<string[]> {
  const records = await dnsLookup(host, { all: true, verbatim: true });
  return records.map((record) => record.address);
}

/** Resolve and vet a host. Every address must be public, not just the first. */
async function vetHost(host: string, options: SafeFetchOptions): Promise<string> {
  const blocked = options.isBlockedIp ?? isPrivateAddress;
  const bare = host.replace(/^\[|\]$/g, '');
  let addresses: string[];
  if (isIP(bare)) {
    addresses = [bare];
  } else {
    try {
      addresses = await (options.resolveHost ?? defaultResolve)(bare);
    } catch {
      throw new SafeFetchError(`Could not resolve ${host}.`, 'DNS');
    }
  }
  if (addresses.length === 0) throw new SafeFetchError(`Could not resolve ${host}.`, 'DNS');
  if (addresses.some(blocked)) {
    throw new SafeFetchError(`${host} points to a private or reserved address.`, 'PRIVATE_ADDRESS');
  }
  return addresses[0];
}

function vetUrl(raw: string, options: SafeFetchOptions): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new SafeFetchError('That is not a valid URL.', 'SCHEME');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new SafeFetchError('Only http and https URLs can be fetched.', 'SCHEME');
  }
  if (url.username || url.password) throw new SafeFetchError('URLs with credentials are not fetched.', 'SCHEME');
  const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
  if (!(options.allowedPorts ?? [80, 443]).includes(port)) {
    throw new SafeFetchError('Only ports 80 and 443 are allowed.', 'PORT');
  }
  return url;
}

type RawResult = { status: number; headers: Headers; body: string; location: string | null };

function requestOnce(url: URL, address: string, options: SafeFetchOptions, deadline: number): Promise<RawResult> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const client = url.protocol === 'https:' ? https : http;
  // Pin the connection to the address we already checked.
  const pinned: LookupFunction = (_hostname, lookupOptions, callback) => {
    const family = isIP(address) === 6 ? 6 : 4;
    if (typeof lookupOptions === 'object' && lookupOptions && 'all' in lookupOptions && lookupOptions.all) {
      (callback as unknown as (error: null, addresses: { address: string; family: number }[]) => void)(null, [{ address, family }]);
    } else {
      callback(null, address, family);
    }
  };

  return new Promise((resolve, reject) => {
    const remaining = Math.max(1, deadline - Date.now());
    const request = client.request(
      {
        protocol: url.protocol,
        hostname: url.hostname.replace(/^\[|\]$/g, ''),
        port: url.port || undefined,
        path: `${url.pathname}${url.search}`,
        method: options.method ?? 'GET',
        lookup: pinned,
        servername: isIP(url.hostname) ? undefined : url.hostname,
        headers: {
          'user-agent': options.userAgent ?? defaultUserAgent,
          accept: 'text/html,application/xhtml+xml,application/xml,text/plain;q=0.9,*/*;q=0.5',
          'accept-encoding': 'gzip, deflate, br',
          ...options.headers,
        },
        timeout: remaining,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const headers = new Headers();
        for (const [key, value] of Object.entries(response.headers)) {
          if (typeof value === 'string') headers.set(key, value);
          else if (Array.isArray(value)) headers.set(key, value.join(', '));
        }
        const location = status >= 300 && status < 400 ? (response.headers.location ?? null) : null;
        if (location || options.method === 'HEAD') {
          response.resume();
          resolve({ status, headers, body: '', location });
          return;
        }

        const encoding = String(response.headers['content-encoding'] ?? '').toLowerCase();
        const decoder =
          encoding === 'gzip' || encoding === 'x-gzip'
            ? zlib.createGunzip()
            : encoding === 'deflate'
              ? zlib.createInflate()
              : encoding === 'br'
                ? zlib.createBrotliDecompress()
                : null;
        const stream = decoder ? response.pipe(decoder) : response;

        const chunks: Buffer[] = [];
        let size = 0;
        stream.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            request.destroy();
            stream.destroy();
            reject(new SafeFetchError(`Response is larger than ${Math.round(maxBytes / 1024)} KB.`, 'TOO_LARGE'));
            return;
          }
          chunks.push(chunk);
        });
        stream.on('end', () => resolve({ status, headers, body: Buffer.concat(chunks).toString('utf8'), location: null }));
        stream.on('error', (error) => reject(new SafeFetchError(error.message, 'NETWORK')));
      },
    );
    request.on('timeout', () => {
      request.destroy();
      reject(new SafeFetchError('The site took too long to respond.', 'TIMEOUT'));
    });
    request.on('error', (error) => {
      if (error instanceof SafeFetchError) reject(error);
      else reject(new SafeFetchError(error.message, 'NETWORK'));
    });
    request.end();
  });
}

/** Fetch a user-supplied URL safely. Throws SafeFetchError on anything unsafe. */
export async function safeFetchText(input: string, options: SafeFetchOptions = {}): Promise<SafeResponse> {
  const cacheable = options.cache !== false && (options.method ?? 'GET') === 'GET';
  const cached = cacheable ? cache.get(input) : undefined;
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.response;

  let url = vetUrl(input, options);
  if (options.respectRobots) await assertRobotsAllow(url, options);

  const deadline = Date.now() + (options.timeoutMs ?? DEFAULT_TIMEOUT);
  const maxRedirects = options.maxRedirects ?? 5;
  let redirects = 0;

  for (;;) {
    if (Date.now() >= deadline) throw new SafeFetchError('The site took too long to respond.', 'TIMEOUT');
    const address = await vetHost(url.hostname, options);
    const result = await requestOnce(url, address, options, deadline);
    if (result.location) {
      if (redirects >= maxRedirects) throw new SafeFetchError('Too many redirects.', 'TOO_MANY_REDIRECTS');
      redirects += 1;
      // Every hop is vetted again: scheme, port and the new host's addresses.
      url = vetUrl(new URL(result.location, url).toString(), options);
      continue;
    }
    const response: SafeResponse = {
      url: url.toString(),
      status: result.status,
      ok: result.status >= 200 && result.status < 300,
      headers: result.headers,
      body: result.body,
      redirects,
    };
    if (cacheable) cache.set(input, { at: Date.now(), response });
    return response;
  }
}

/** `fetch`-compatible wrapper for code that takes an injectable fetch (the site audit). */
export async function safeFetch(input: string | URL, init?: RequestInit): Promise<Response> {
  const result = await safeFetchText(String(input), {
    method: init?.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: init?.headers ? Object.fromEntries(new Headers(init.headers).entries()) : undefined,
  });
  return new Response(result.body, { status: result.status, headers: result.headers });
}

/** Test hook. */
export function clearSafeFetchCache(): void {
  cache.clear();
}

// ───────────────────────────── robots.txt ─────────────────────────────

export type RobotsGroup = { agents: string[]; rules: { allow: boolean; path: string }[] };

/** Minimal robots.txt parser: groups of user-agents with allow/disallow rules. */
export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const index = line.indexOf(':');
    if (index === -1) continue;
    const field = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if ((field === 'allow' || field === 'disallow') && current) {
      lastWasAgent = false;
      // An empty Disallow means "allow everything".
      if (field === 'disallow' && value === '') continue;
      current.rules.push({ allow: field === 'allow', path: value });
    } else {
      lastWasAgent = false;
    }
  }
  return groups;
}

function ruleMatches(rulePath: string, path: string): boolean {
  const anchored = rulePath.endsWith('$');
  const pattern = (anchored ? rulePath.slice(0, -1) : rulePath)
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${pattern}${anchored ? '$' : ''}`).test(path);
}

/** Longest matching rule wins; Allow wins a tie. Unknown agents fall back to `*`. */
export function robotsAllows(groups: RobotsGroup[], userAgent: string, path: string): boolean {
  const token = userAgent.toLowerCase().split('/')[0];
  const specific = groups.filter((group) => group.agents.some((agent) => agent !== '*' && token.includes(agent)));
  const applicable = specific.length > 0 ? specific : groups.filter((group) => group.agents.includes('*'));
  let best: { allow: boolean; length: number } | null = null;
  for (const rule of applicable.flatMap((group) => group.rules)) {
    if (!ruleMatches(rule.path, path)) continue;
    const length = rule.path.length;
    if (!best || length > best.length || (length === best.length && rule.allow)) best = { allow: rule.allow, length };
  }
  return best ? best.allow : true;
}

async function assertRobotsAllow(url: URL, options: SafeFetchOptions): Promise<void> {
  if (url.pathname === '/robots.txt') return;
  let robots: SafeResponse;
  try {
    robots = await safeFetchText(`${url.origin}/robots.txt`, { ...options, respectRobots: false });
  } catch {
    return; // No robots.txt (or unreachable) means no restrictions.
  }
  if (!robots.ok) return;
  if (!robotsAllows(parseRobots(robots.body), options.userAgent ?? defaultUserAgent, url.pathname)) {
    throw new SafeFetchError('That page asks bots not to fetch it (robots.txt).', 'ROBOTS');
  }
}

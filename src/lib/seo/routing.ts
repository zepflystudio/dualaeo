import { prisma } from '@/lib/db';

/**
 * Redirects and archived (410) paths, loaded once and cached per process for
 * five minutes, so middleware never queries the database per request.
 */
type RoutingTable = { redirects: Map<string, { to: string; code: number; id: string }>; gone: Set<string>; at: number };

const TTL_MS = 5 * 60 * 1000;
let table: RoutingTable | null = null;
let loading: Promise<RoutingTable> | null = null;

async function load(): Promise<RoutingTable> {
  const [redirects, archived] = await Promise.all([
    prisma.redirect.findMany({ select: { id: true, from: true, to: true, code: true } }),
    prisma.contentPage.findMany({ where: { status: 'ARCHIVED' }, select: { path: true } }),
  ]);
  return {
    redirects: new Map(redirects.map((row) => [row.from.toLowerCase(), { to: row.to, code: row.code, id: row.id }])),
    gone: new Set(archived.map((row) => row.path.toLowerCase())),
    at: Date.now(),
  };
}

export async function routingTable(): Promise<RoutingTable> {
  if (table && Date.now() - table.at < TTL_MS) return table;
  loading ??= load()
    .then((fresh) => {
      table = fresh;
      return fresh;
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Admin saves call this so the change applies at once in this process. */
export function clearRoutingTable(): void {
  table = null;
}

export function recordRedirectHit(id: string): void {
  void prisma.redirect
    .update({ where: { id }, data: { hits: { increment: 1 }, lastHitAt: new Date() } })
    .catch(() => undefined);
}

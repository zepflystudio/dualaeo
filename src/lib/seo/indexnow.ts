import { randomBytes } from 'node:crypto';
import { enqueue } from '@/jobs/boss';
import { QUEUES } from '@/jobs/queues';
import { isAiMock } from '@/lib/env';
import { getProviderConfig, setProviderConfig } from '@/lib/settings';
import { siteInfo, absoluteUrl } from './site';

/**
 * IndexNow (spec 11.6): the key is generated once and stored encrypted with
 * the other provider settings, served at /<key>.txt, and changed URLs are
 * pinged in batches from a job.
 */
export async function indexNowKey(): Promise<string> {
  const config = await getProviderConfig('indexnow').catch(() => ({}) as Record<string, string>);
  if (config.key && /^[a-f0-9]{16,128}$/.test(config.key)) return config.key;
  const key = randomBytes(16).toString('hex');
  await setProviderConfig('indexnow', { key });
  return key;
}

/** Queue URLs (paths or absolute) for the next batch ping. */
export async function queueIndexNow(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const site = await siteInfo();
  const urls = [...new Set(paths.map((path) => absoluteUrl(site, path)))];
  // One job per minute-bucket batches rapid edits together.
  const bucket = new Date().toISOString().slice(0, 16);
  await enqueue(QUEUES.indexNowPing, { urls }, { singletonKey: `indexnow:${bucket}:${urls.join('|').slice(0, 200)}` });
}

export async function pingIndexNow(urls: string[]): Promise<{ sent: number; status: number | null }> {
  if (urls.length === 0) return { sent: 0, status: null };
  // Never ping search engines from development or tests.
  if (isAiMock()) return { sent: 0, status: null };
  const site = await siteInfo();
  const key = await indexNowKey();
  const sample = urls.slice(0, 3).join(' ').slice(0, 300);
  const { prisma } = await import('@/lib/db');
  let response: Response;
  try {
    response = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: new URL(site.origin).host,
        key,
        keyLocation: `${site.origin}/${key}.txt`,
        urlList: urls.slice(0, 10_000),
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    await prisma.indexNowPing.create({
      data: { urls: urls.length, sample, ok: false, error: error instanceof Error ? error.message.slice(0, 200) : 'failed' },
    });
    throw error;
  }
  await prisma.indexNowPing.create({
    data: { urls: urls.length, sample, ok: response.ok, status: response.status },
  });
  return { sent: urls.length, status: response.status };
}

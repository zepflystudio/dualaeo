import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { requireUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const DIST = path.join(process.cwd(), 'wordpress-plugin', 'dist');

/**
 * Serves the built plugin zip. Run `pnpm plugin:build` to produce it — it is
 * a build artefact, not something we keep in git.
 */
export async function GET(): Promise<Response> {
  await requireUser();

  let files: string[];
  try {
    files = (await readdir(DIST)).filter((file) => file.endsWith('.zip')).sort();
  } catch {
    return new Response('The plugin has not been built yet. Run `pnpm plugin:build`.', {
      status: 404,
    });
  }

  const latest = files.at(-1);
  if (!latest) {
    return new Response('The plugin has not been built yet. Run `pnpm plugin:build`.', {
      status: 404,
    });
  }

  const zip = await readFile(path.join(DIST, latest));

  return new Response(zip as unknown as BodyInit, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${latest}"`,
      'cache-control': 'no-store',
    },
  });
}

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { PassThrough } from 'node:stream';
// archiver v8 exports format classes, not a factory function.
import { ZipArchive } from 'archiver';
import { appUrl } from '@/lib/env';
import { createInstallToken } from '@/lib/integrations/install-token';
import { requireUser } from '@/lib/session';
import { resolveWorkspaceAccess } from '@/lib/workspace';

export const dynamic = 'force-dynamic';

const SOURCE = path.join(process.cwd(), 'wordpress-plugin', 'aeo-platform');
const DIST = path.join(process.cwd(), 'wordpress-plugin', 'dist');

/** PHP string literal: only quotes and backslashes need escaping inside single quotes. */
function phpString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function zipWithConfig(config: string): Promise<Buffer> {
  const archive = new ZipArchive({ zlib: { level: 9 } });
  const sink = new PassThrough();
  const chunks: Buffer[] = [];
  sink.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve, reject) => {
    sink.on('end', () => resolve());
    archive.on('error', (error: unknown) => reject(error));
  });
  archive.pipe(sink);
  // WordPress expects the plugin folder at the root of the archive.
  archive.directory(SOURCE, 'aeo-platform');
  archive.append(config, { name: 'aeo-platform/config.php' });
  await archive.finalize();
  await done;
  return Buffer.concat(chunks);
}

/**
 * `?workspace=<id>`: a plugin that connects itself on activation (spec 20, A2) —
 * the zip carries a signed install token for that workspace only. Without the
 * parameter, the generic built zip from `pnpm plugin:build` is served.
 */
export async function GET(request: Request): Promise<Response> {
  const user = await requireUser();
  const workspaceId = new URL(request.url).searchParams.get('workspace');

  if (workspaceId) {
    await resolveWorkspaceAccess({ id: user.id, role: user.role }, workspaceId);
    const token = createInstallToken(workspaceId, 'wp-install');
    const config = [
      '<?php',
      '// Generated for one BrandStudio360 workspace. Lets the plugin connect itself on activation.',
      "if ( ! defined( 'ABSPATH' ) ) { exit; }",
      `define( 'AEO_PLATFORM_INSTALL_TOKEN', ${phpString(token)} );`,
      `define( 'AEO_PLATFORM_APP_URL', ${phpString(appUrl())} );`,
      '',
    ].join('\n');
    try {
      const zip = await zipWithConfig(config);
      return new Response(zip as unknown as BodyInit, {
        headers: {
          'content-type': 'application/zip',
          'content-disposition': 'attachment; filename="brandstudio360-autopilot.zip"',
          'cache-control': 'no-store',
        },
      });
    } catch {
      return new Response('The plugin source is not available on this server.', { status: 404 });
    }
  }

  let files: string[];
  try {
    files = (await readdir(DIST)).filter((file) => file.endsWith('.zip')).sort();
  } catch {
    return new Response('The plugin has not been built yet. Run `pnpm plugin:build`.', { status: 404 });
  }
  const latest = files.at(-1);
  if (!latest) return new Response('The plugin has not been built yet. Run `pnpm plugin:build`.', { status: 404 });

  const zip = await readFile(path.join(DIST, latest));
  return new Response(zip as unknown as BodyInit, {
    headers: {
      'content-type': 'application/zip',
      'content-disposition': `attachment; filename="${latest}"`,
      'cache-control': 'no-store',
    },
  });
}

import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
// archiver v8 exports format classes, not a factory function.
import { ZipArchive } from 'archiver';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = path.join(ROOT, 'wordpress-plugin', 'aeo-platform');
const OUT_DIR = path.join(ROOT, 'wordpress-plugin', 'dist');

/** Packages the plugin folder into an installable zip. */
async function main(): Promise<void> {
  const mainFile = await readFile(path.join(SOURCE, 'aeo-platform.php'), 'utf8');
  const version = /^\s*\*\s*Version:\s*(.+)$/m.exec(mainFile)?.[1]?.trim() ?? '0.0.0';

  await mkdir(OUT_DIR, { recursive: true });
  const target = path.join(OUT_DIR, `aeo-platform-${version}.zip`);
  await rm(target, { force: true });

  const output = createWriteStream(target);
  const archive = new ZipArchive({ zlib: { level: 9 } });

  const done = new Promise<void>((resolve, reject) => {
    output.on('close', () => resolve());
    archive.on('error', (error: unknown) => reject(error));
  });

  archive.pipe(output);
  // WordPress expects the plugin folder at the root of the archive.
  archive.directory(SOURCE, 'aeo-platform');
  await archive.finalize();
  await done;

  console.log(`Built ${path.relative(ROOT, target)} (${archive.pointer()} bytes, v${version})`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});

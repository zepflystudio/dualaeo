import 'dotenv/config';

/** Background worker process: `pnpm worker`. All queues live in src/jobs. */
async function main(): Promise<void> {
  const { startWorker } = await import('./jobs/runtime');
  await startWorker();
}

main().catch((error: unknown) => {
  console.error('[worker] fatal', error);
  process.exit(1);
});

/**
 * Background worker process (pg-boss). Queues and processors are registered in
 * phase P3; this entrypoint stays the single place the worker boots from.
 */
async function main(): Promise<void> {
  const { startWorker } = await import('./jobs/runtime');
  await startWorker();
}

main().catch((error: unknown) => {
  console.error('[worker] fatal', error);
  process.exit(1);
});

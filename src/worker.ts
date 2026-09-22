import 'dotenv/config';

/**
 * A liveness endpoint, so a platform health check (and the E2E suite) can tell
 * the worker apart from the web app. Off unless WORKER_HEALTH_PORT is set.
 */
async function startHealthServer(port: number): Promise<void> {
  const { createServer } = await import('node:http');
  const server = createServer((request, response) => {
    if (request.url === '/health') {
      response.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(port, '0.0.0.0', resolve));
  console.log(`[worker] health endpoint on :${port}`);
}

/** Background worker process: `pnpm worker`. All queues live in src/jobs. */
async function main(): Promise<void> {
  const { startWorker } = await import('./jobs/runtime');
  await startWorker();

  const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? 0);
  if (healthPort > 0) await startHealthServer(healthPort);
}

main().catch((error: unknown) => {
  console.error('[worker] fatal', error);
  process.exit(1);
});

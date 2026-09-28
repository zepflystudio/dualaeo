import 'dotenv/config';

/**
 * A liveness endpoint, so a platform health check (and the E2E suite) can tell
 * the worker apart from the web app. It answers /api/health as well, because
 * both services are deployed from one config and share its health check path.
 */
async function startHealthServer(port: number): Promise<void> {
  const { createServer } = await import('node:http');
  const server = createServer((request, response) => {
    if (request.url === '/health' || request.url === '/api/health') {
      response.writeHead(200, { 'content-type': 'text/plain' }).end('ok');
      return;
    }
    response.writeHead(404).end();
  });
  // A second worker on one machine must not die on the port: the queue is
  // shared, the endpoint is a convenience.
  await new Promise<void>((resolve) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      console.warn(`[worker] no health endpoint (${error.code ?? 'error'} on :${port})`);
      resolve();
    });
    server.listen(port, '0.0.0.0', resolve);
  });
  if (server.listening) console.log(`[worker] health endpoint on :${port}`);
}

/** Background worker process: `pnpm worker`. All queues live in src/jobs. */
async function main(): Promise<void> {
  const { startWorker } = await import('./jobs/runtime');
  await startWorker();

  // In production PORT is what the platform probes; locally the endpoint stays
  // off unless a test asks for it by name.
  const healthPort = Number(process.env.WORKER_HEALTH_PORT ?? process.env.PORT ?? 0);
  if (healthPort > 0) await startHealthServer(healthPort);
}

main().catch((error: unknown) => {
  console.error('[worker] fatal', error);
  process.exit(1);
});

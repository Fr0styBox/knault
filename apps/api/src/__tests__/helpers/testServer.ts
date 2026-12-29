import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Router } from 'express';
import { errorHandler } from '../../middleware/errorHandler.js';

export function buildTestApp(...routers: Router[]) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  for (const router of routers) {
    app.use('/api', router);
  }
  app.use(errorHandler);
  return app;
}

/**
 * Mounts an Express app on an ephemeral loopback port (`127.0.0.1:0`),
 * passes the base URL to `fn`, and always closes the server in `finally`.
 */
export async function withTestServer<T>(
  app: express.Express,
  fn: (baseUrl: string) => Promise<T>,
): Promise<T> {
  const server: Server = await new Promise((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    return await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

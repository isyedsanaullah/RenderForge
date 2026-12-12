import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PANEL_DIST = path.resolve(__dirname, '../../../panel/dist');

export async function registerStaticUi(
  app: FastifyInstance,
  panelDistDir: string = DEFAULT_PANEL_DIST
): Promise<void> {
  const indexHtmlPath = path.join(panelDistDir, 'index.html');
  const hasBuiltUi = fs.existsSync(indexHtmlPath);

  if (hasBuiltUi) {
    await app.register(fastifyStatic, {
      root: panelDistDir,
      prefix: '/',
      wildcard: false,
    });
  }

  app.setNotFoundHandler((req, reply) => {
    const cleanPath = req.url.split('?')[0] ?? req.url;
    if (cleanPath === '/api' || cleanPath.startsWith('/api/')) {
      return reply.code(404).send({
        error: {
          code: 'NOT_FOUND',
          message: 'Route not found',
        },
      });
    }

    if (hasBuiltUi && req.method === 'GET') {
      return reply.sendFile('index.html');
    }

    return reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });
}

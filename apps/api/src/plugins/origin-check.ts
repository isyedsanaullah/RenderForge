import type { FastifyInstance } from 'fastify';
import { AppError } from '../lib/errors.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function registerOriginCheck(app: FastifyInstance): void {
  app.addHook('onRequest', async (req) => {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      return;
    }

    const cleanPath = req.url.split('?')[0] ?? req.url;
    if (cleanPath === '/api/cron' || cleanPath.startsWith('/api/cron/')) {
      return;
    }

    const origin = req.headers.origin;
    if (typeof origin !== 'string' || origin !== app.env.PANEL_ORIGIN) {
      throw new AppError(403, 'FORBIDDEN_ORIGIN', 'Invalid or missing Origin header');
    }
  });
}

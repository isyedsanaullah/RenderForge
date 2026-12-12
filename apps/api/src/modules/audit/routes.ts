import type { AppInstance } from '../../app.js';
import { requireAdmin } from '../auth/session.js';
import { queryAuditLogs } from './repo.js';
import { auditQuerySchema } from './schema.js';

export function registerAuditRoutes(app: AppInstance): void {
  app.get(
    '/api/audit',
    {
      schema: {
        querystring: auditQuerySchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const { items, nextCursor } = await queryAuditLogs(app.db, req.query);
      return reply.code(200).send({
        items: items.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        })),
        nextCursor,
      });
    }
  );
}

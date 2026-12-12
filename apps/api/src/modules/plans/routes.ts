import { z } from 'zod';
import type { AppInstance } from '../../app.js';
import { requireAdmin } from '../auth/session.js';
import { createPlanSchema, listPlansQuerySchema, updatePlanSchema } from './schema.js';
import { createPlan, getPlans, updatePlan } from './service.js';

const idParamsSchema = z.object({
  id: z.string().uuid(),
});

export function registerPlanRoutes(app: AppInstance): void {
  app.get(
    '/api/plans',
    {
      schema: {
        querystring: listPlansQuerySchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const list = await getPlans(app.db, req.query);
      return reply.code(200).send({ plans: list });
    }
  );

  app.post(
    '/api/plans',
    {
      schema: {
        body: createPlanSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const plan = await createPlan(app.db, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(201).send({ plan });
    }
  );

  app.patch(
    '/api/plans/:id',
    {
      schema: {
        params: idParamsSchema,
        body: updatePlanSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const plan = await updatePlan(app.db, req.params.id, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send({ plan });
    }
  );
}

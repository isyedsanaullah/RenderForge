import { z } from 'zod';
import type { AppInstance } from '../../app.js';
import { requireAdmin, requireFreshTotp } from '../auth/session.js';
import {
  changeShopPlanSchema,
  changeShopStatusSchema,
  createShopSchema,
  listShopsQuerySchema,
  retryShopSchema,
} from './schema.js';
import {
  createShopWithProvisioning,
  getShopDetail,
  getShopLiveMetrics,
  getShops,
  resetShopOwnerPassword,
  retryShopSyncOrProvisioning,
  revealShopCnic,
  syncShopsFromProducts,
  updateShopPlan,
  updateShopStatus,
} from './service.js';

const idParamsSchema = z.object({
  id: z.string().uuid(),
});

export function registerShopRoutes(app: AppInstance): void {
  app.get(
    '/api/shops',
    {
      schema: {
        querystring: listShopsQuerySchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const items = await getShops(app, req.query);
      return reply.code(200).send({ shops: items });
    }
  );

  app.post('/api/shops/sync', async (req, reply) => {
    requireAdmin(req);
    const result = await syncShopsFromProducts(app, {
      adminId: req.admin!.id,
      ip: req.ip ?? null,
      requestId: req.id,
    });
    return reply.code(200).send(result);
  });

  app.get(
    '/api/shops/:id',
    {
      schema: {
        params: idParamsSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const shop = await getShopDetail(app, req.params.id);
      return reply.code(200).send({ shop });
    }
  );

  app.get(
    '/api/shops/:id/live',
    {
      schema: {
        params: idParamsSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const stats = await getShopLiveMetrics(app, req.params.id, req.id);
      return reply.code(200).send({ stats });
    }
  );

  app.get(
    '/api/shops/:id/cnic',
    {
      schema: {
        params: idParamsSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const cnic = await revealShopCnic(app, req.params.id, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send({ cnic });
    }
  );

  app.post(
    '/api/shops',
    {
      schema: {
        body: createShopSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const result = await createShopWithProvisioning(app, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(201).send(result);
    }
  );

  app.post(
    '/api/shops/:id/retry',
    {
      schema: {
        params: idParamsSchema,
        body: retryShopSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const result = await retryShopSyncOrProvisioning(app, req.params.id, req.body.mongoUri, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send(result);
    }
  );

  app.patch(
    '/api/shops/:id/status',
    {
      schema: {
        params: idParamsSchema,
        body: changeShopStatusSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const shop = await updateShopStatus(app, req.params.id, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send({ shop });
    }
  );

  app.patch(
    '/api/shops/:id/plan',
    {
      schema: {
        params: idParamsSchema,
        body: changeShopPlanSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const shop = await updateShopPlan(app, req.params.id, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send({ shop });
    }
  );

  app.post(
    '/api/shops/:id/reset-owner-password',
    {
      schema: {
        params: idParamsSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const result = await resetShopOwnerPassword(app, req.params.id, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send(result);
    }
  );
}

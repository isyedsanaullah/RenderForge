import { z } from 'zod';
import type { AppInstance } from '../../app.js';
import { requireAdmin, requireFreshTotp } from '../auth/session.js';
import { createPaymentSchema, listPaymentsQuerySchema, voidPaymentSchema } from './schema.js';
import { getPaymentDetail, getPayments, recordPayment, voidPayment } from './service.js';

const idParamsSchema = z.object({
  id: z.string().uuid(),
});

export function registerBillingRoutes(app: AppInstance): void {
  app.get(
    '/api/payments',
    {
      schema: {
        querystring: listPaymentsQuerySchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const items = await getPayments(app, req.query);
      return reply.code(200).send({ payments: items });
    }
  );

  app.get(
    '/api/payments/:id',
    {
      schema: {
        params: idParamsSchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const payment = await getPaymentDetail(app, req.params.id);
      return reply.code(200).send({ payment });
    }
  );

  app.post(
    '/api/payments',
    {
      schema: {
        body: createPaymentSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const result = await recordPayment(app, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(201).send(result);
    }
  );

  app.post(
    '/api/payments/:id/void',
    {
      schema: {
        params: idParamsSchema,
        body: voidPaymentSchema,
      },
    },
    async (req, reply) => {
      await requireFreshTotp()(req);
      const result = await voidPayment(app, req.params.id, req.body, {
        adminId: req.admin!.id,
        ip: req.ip ?? null,
        requestId: req.id,
      });
      return reply.code(200).send(result);
    }
  );
}

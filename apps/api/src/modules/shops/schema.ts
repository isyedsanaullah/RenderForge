import { z } from 'zod';
import { productKeySchema } from '../plans/schema.js';
import { normalizeCnic, normalizePkPhone } from './validators.js';

export const shopStatusSchema = z.enum([
  'provisioning',
  'pending',
  'trial',
  'active',
  'suspended',
  'archived',
]);

export const listShopsQuerySchema = z.object({
  product: productKeySchema.optional(),
  status: shopStatusSchema.optional(),
  search: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().optional()
  ),
  overdue: z.preprocess(
    (v) => (v === 'true' || v === true ? true : undefined),
    z.boolean().optional()
  ),
});

export const createShopSchema = z
  .object({
    product: productKeySchema,
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens')
      .min(2)
      .max(60),
    companyName: z.string().trim().min(2).max(120),
    ownerName: z.string().trim().min(2).max(120),
    cnic: z.string().refine((val) => {
      try {
        normalizeCnic(val);
        return true;
      } catch {
        return false;
      }
    }, 'CNIC must be XXXXX-XXXXXXX-X or 13 digits'),
    ownerPhone: z.string().refine((val) => {
      try {
        normalizePkPhone(val);
        return true;
      } catch {
        return false;
      }
    }, 'Phone must be a valid Pakistan mobile number (03XXXXXXXXX or +923XXXXXXXXX)'),
    ownerEmail: z.string().trim().email(),
    logoUrl: z.string().trim().url('Logo URL must be a valid URL'),
    planId: z.string().uuid(),
    status: z.enum(['active', 'trial', 'pending']).default('active'),
    trialDays: z.number().int().min(1).max(365).optional(),
    mongoUri: z.string().trim().min(1).optional(),
    dbLabel: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.product === 'kap' && !val.mongoUri) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mongoUri'],
        message: 'mongoUri is required when creating a KAP shop',
      });
    }
  });

export const retryShopSchema = z.object({
  mongoUri: z.string().trim().min(1).optional(),
});

export const changeShopStatusSchema = z.object({
  status: z.enum(['pending', 'trial', 'active', 'suspended', 'archived']),
  statusReason: z.string().trim().min(3).max(500),
  confirmName: z.string().optional(),
});

export const changeShopPlanSchema = z.object({
  planId: z.string().uuid(),
});

export type CreateShopRequest = z.infer<typeof createShopSchema>;
export type ListShopsQuery = z.infer<typeof listShopsQuerySchema>;
export type ChangeShopStatusInput = z.infer<typeof changeShopStatusSchema>;
export type ChangeShopPlanInput = z.infer<typeof changeShopPlanSchema>;

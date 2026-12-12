import { z } from 'zod';

export const paymentMethodSchema = z.enum([
  'cash',
  'jazzcash',
  'easypaisa',
  'bank',
  'raast',
  'other',
]);

const dateStrSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createPaymentSchema = z
  .object({
    shopId: z.string().uuid(),
    amountPaisa: z.number().int().positive('amountPaisa must be greater than 0'),
    method: paymentMethodSchema,
    reference: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
      z.string().trim().max(120).nullable().optional()
    ),
    periodFrom: dateStrSchema,
    periodTo: dateStrSchema,
    notes: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() === '' ? null : v),
      z.string().trim().max(1000).nullable().optional()
    ),
  })
  .superRefine((val, ctx) => {
    if (val.periodTo <= val.periodFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['periodTo'],
        message: 'periodTo must be strictly after periodFrom',
      });
    }
  });

export const voidPaymentSchema = z.object({
  voidReason: z.string().trim().min(3, 'voidReason is required').max(500),
});

export const listPaymentsQuerySchema = z.object({
  shopId: z.string().uuid().optional(),
  includeVoided: z.preprocess(
    (v) => v === 'true' || v === true,
    z.boolean().default(false)
  ),
});

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type VoidPaymentInput = z.infer<typeof voidPaymentSchema>;
export type ListPaymentsQuery = z.infer<typeof listPaymentsQuerySchema>;

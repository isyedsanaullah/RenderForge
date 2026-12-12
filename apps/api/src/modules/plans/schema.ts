import { z } from 'zod';

export const productKeySchema = z.enum(['kap', 'printq']);
export type ProductKey = z.infer<typeof productKeySchema>;

export const kapLimitsSchema = z
  .object({
    maxEmployees: z.number().int().min(0).optional(),
    maxProducts: z.number().int().min(0).optional(),
  })
  .strict();

export const printqLimitsSchema = z
  .object({
    maxStaff: z.number().int().min(0).optional(),
    maxPrinters: z.number().int().min(0).optional(),
  })
  .strict();

export function validateLimitsForProduct(
  product: ProductKey,
  limits: Record<string, unknown>
): Record<string, number> {
  const schema = product === 'kap' ? kapLimitsSchema : printqLimitsSchema;
  const parsed = schema.safeParse(limits);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(issue ? `Invalid plan limits: ${issue.message}` : 'Invalid plan limits');
  }
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(parsed.data)) {
    if (typeof v === 'number') {
      clean[k] = v;
    }
  }
  return clean;
}

export const createPlanSchema = z
  .object({
    product: productKeySchema,
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens'),
    name: z.string().trim().min(2).max(120),
    pricePaisa: z.number().int().min(0),
    billingCycle: z.enum(['monthly', 'yearly']),
    limits: z.record(z.string(), z.unknown()).default({}),
    isActive: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    const schema = val.product === 'kap' ? kapLimitsSchema : printqLimitsSchema;
    const res = schema.safeParse(val.limits);
    if (!res.success) {
      for (const issue of res.error.issues) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['limits', ...issue.path],
          message: issue.message,
        });
      }
    }
  });

export const updatePlanSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  pricePaisa: z.number().int().min(0).optional(),
  billingCycle: z.enum(['monthly', 'yearly']).optional(),
  limits: z.record(z.string(), z.unknown()).optional(),
  isActive: z.boolean().optional(),
});

export const listPlansQuerySchema = z.object({
  product: productKeySchema.optional(),
  activeOnly: z.preprocess(
    (v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined),
    z.boolean().optional()
  ),
});

export type CreatePlanInput = z.infer<typeof createPlanSchema>;
export type UpdatePlanInput = z.infer<typeof updatePlanSchema>;
export type ListPlansQuery = z.infer<typeof listPlansQuerySchema>;

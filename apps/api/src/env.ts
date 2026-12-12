import { z } from 'zod';

const optionalNonEmpty = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().min(1).optional()
);

const optionalUrl = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().url().optional()
);

const optionalPositiveInt = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.coerce.number().int().positive().optional()
);

function parseTrustProxy(
  raw: unknown
): boolean | string | ((address: string, hop: number) => boolean) {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return (_addr: string, hop: number) => hop <= raw;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.toLowerCase() === 'false') return false;
  if (trimmed.toLowerCase() === 'true') return true;
  if (/^\d+$/.test(trimmed)) {
    const maxHops = Number(trimmed);
    return (_addr: string, hop: number) => hop <= maxHops;
  }
  return trimmed;
}

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4100),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    DATABASE_SSL: z.string().optional(),
    RF_ENC_KEY: z
      .string()
      .min(1, 'RF_ENC_KEY is required')
      .refine((val) => {
        try {
          return Buffer.from(val, 'base64').length === 32;
        } catch {
          return false;
        }
      }, 'RF_ENC_KEY must base64-decode to exactly 32 bytes'),
    PANEL_ORIGIN: z.string().url('PANEL_ORIGIN must be a valid origin URL'),
    TRUST_PROXY: z.unknown().transform(parseTrustProxy),
    SESSION_COOKIE_NAME: z.string().min(1).default('__Host-rf_session'),

    PRODUCT_KAP_URL: optionalUrl,
    PRODUCT_KAP_SECRET: optionalNonEmpty,
    PRODUCT_PRINTQ_URL: optionalUrl,
    PRODUCT_PRINTQ_SECRET: optionalNonEmpty,

    RF_CLOUDINARY_CLOUD_NAME: optionalNonEmpty,
    RF_CLOUDINARY_API_KEY: optionalNonEmpty,
    RF_CLOUDINARY_API_SECRET: optionalNonEmpty,

    CRON_SECRET: optionalNonEmpty,
    AUTO_SUSPEND_AFTER_DAYS: optionalPositiveInt,
  })
  .superRefine((data, ctx) => {
    if (data.PRODUCT_KAP_URL && !data.PRODUCT_KAP_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PRODUCT_KAP_SECRET'],
        message: 'PRODUCT_KAP_SECRET is required when PRODUCT_KAP_URL is set',
      });
    }
    if (data.PRODUCT_PRINTQ_URL && !data.PRODUCT_PRINTQ_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PRODUCT_PRINTQ_SECRET'],
        message: 'PRODUCT_PRINTQ_SECRET is required when PRODUCT_PRINTQ_URL is set',
      });
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, unknown> = process.env): AppEnv {
  return envSchema.parse(source);
}

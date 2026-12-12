import crypto from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { createDbClient, type RenderForgeDb } from '@renderforge/db';
import { loadEnv, type AppEnv } from './env.js';
import { uploadShopLogoToCloudinary, type LogoUploader } from './lib/cloudinary.js';
import { registerErrorHandler } from './plugins/error-handler.js';
import { registerOriginCheck } from './plugins/origin-check.js';
import { registerSecurityPlugins } from './plugins/security.js';
import { registerSessionPlugin } from './plugins/session.js';
import { registerStaticUi } from './plugins/static-ui.js';
import { createProductRegistry, type ProductRegistry } from './products/index.js';
import { registerAuditRoutes } from './modules/audit/routes.js';
import { registerAuthRoutes } from './modules/auth/routes.js';
import { LoginSlowdownTracker } from './modules/auth/slowdown.js';
import { registerPlanRoutes } from './modules/plans/routes.js';
import { registerShopRoutes } from './modules/shops/routes.js';
import { registerUploadRoutes } from './modules/uploads/routes.js';
import { registerBillingRoutes } from './modules/billing/routes.js';
import { registerCronRoutes } from './modules/cron/routes.js';
import { registerDashboardRoutes } from './modules/dashboard/routes.js';

export interface BuildAppOptions {
  env?: AppEnv;
  db?: RenderForgeDb;
  panelDistDir?: string;
  slowdownBaseMs?: number;
  products?: ProductRegistry;
  uploadLogo?: LogoUploader;
}

export async function buildApp(opts: BuildAppOptions = {}) {
  const env = opts.env ?? loadEnv();

  const baseApp = Fastify({
    trustProxy: env.TRUST_PROXY,
    bodyLimit: 65536,
    genReqId: () => crypto.randomUUID(),
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.LOG_LEVEL,
            redact: {
              paths: [
                'req.headers.cookie',
                'req.headers.authorization',
                '*.mongoUri',
                '*.password',
                '*.code',
                '*.cnic',
                '*.ownerCnic',
                '*.owner_cnic_enc',
                '*.totpSecret',
              ],
              censor: '[REDACTED]',
            },
          },
  });

  baseApp.setValidatorCompiler(validatorCompiler);
  baseApp.setSerializerCompiler(serializerCompiler);

  let ownedSql: ReturnType<typeof createDbClient>['sql'] | undefined;
  let db = opts.db;
  if (!db) {
    const client = createDbClient(env.DATABASE_URL);
    db = client.db;
    ownedSql = client.sql;
  }

  baseApp.decorate('env', env);
  baseApp.decorate('db', db);
  baseApp.decorate('products', opts.products ?? createProductRegistry(env));
  baseApp.decorate(
    'uploadLogo',
    opts.uploadLogo ?? ((input) => uploadShopLogoToCloudinary({ ...input, env }))
  );

  baseApp.addHook('onClose', async () => {
    if (ownedSql) {
      await ownedSql.end();
    }
  });

  registerErrorHandler(baseApp);
  await registerSecurityPlugins(baseApp);
  registerOriginCheck(baseApp);
  registerSessionPlugin(baseApp);

  const slowdown = new LoginSlowdownTracker(opts.slowdownBaseMs ?? 500);
  const app = baseApp.withTypeProvider<ZodTypeProvider>();
  app.get('/api/health', async () => ({ ok: true }));
  registerAuthRoutes(app, { slowdown });
  registerAuditRoutes(app);
  registerPlanRoutes(app);
  registerUploadRoutes(app);
  registerShopRoutes(app);
  registerBillingRoutes(app);
  registerDashboardRoutes(app);
  registerCronRoutes(app);

  await registerStaticUi(baseApp, opts.panelDistDir);

  return app;
}

export type AppInstance = Awaited<ReturnType<typeof buildApp>>;

declare module 'fastify' {
  interface FastifyInstance {
    env: AppEnv;
    db: RenderForgeDb;
    products: ProductRegistry;
    uploadLogo: LogoUploader;
  }
}

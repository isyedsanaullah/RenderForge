import type { AppEnv } from '../env.js';
import { AppError } from '../lib/errors.js';
import { KapProductAdapter } from './kap.js';
import { PrintqProductAdapter } from './printq.js';
import type { ProductAdapter, ProductKey } from './types.js';

export interface ProductRegistry {
  getConfiguredProducts(): ProductKey[];
  isProductConfigured(key: ProductKey): boolean;
  getAdapter(key: ProductKey): ProductAdapter;
  findAdapter(key: ProductKey): ProductAdapter | undefined;
}

export function createProductRegistry(
  env: Pick<
    AppEnv,
    'PRODUCT_KAP_URL' | 'PRODUCT_KAP_SECRET' | 'PRODUCT_PRINTQ_URL' | 'PRODUCT_PRINTQ_SECRET'
  >,
  overrides: Partial<Record<ProductKey, ProductAdapter>> = {}
): ProductRegistry {
  const adapters = new Map<ProductKey, ProductAdapter>();

  if (overrides.kap) {
    adapters.set('kap', overrides.kap);
  } else if (env.PRODUCT_KAP_URL && env.PRODUCT_KAP_SECRET) {
    adapters.set(
      'kap',
      new KapProductAdapter({
        baseUrl: env.PRODUCT_KAP_URL,
        secret: env.PRODUCT_KAP_SECRET,
      })
    );
  }

  if (overrides.printq) {
    adapters.set('printq', overrides.printq);
  } else if (env.PRODUCT_PRINTQ_URL && env.PRODUCT_PRINTQ_SECRET) {
    adapters.set(
      'printq',
      new PrintqProductAdapter({
        baseUrl: env.PRODUCT_PRINTQ_URL,
        secret: env.PRODUCT_PRINTQ_SECRET,
      })
    );
  }

  return {
    getConfiguredProducts: () => Array.from(adapters.keys()),
    isProductConfigured: (key: ProductKey) => adapters.has(key),
    findAdapter: (key: ProductKey) => adapters.get(key),
    getAdapter: (key: ProductKey) => {
      const adapter = adapters.get(key);
      if (!adapter) {
        throw new AppError(503, 'PRODUCT_NOT_CONNECTED', `${key} product adapter is not configured`);
      }
      return adapter;
    },
  };
}

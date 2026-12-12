import { ProductHttpClient, type FetchLike } from './http.js';
import {
  ProductError,
  type ActorCtx,
  type CreateShopInput,
  type CreateShopResult,
  type DesiredShopState,
  type ProductAdapter,
  type ShopLiveStats,
  type ShopSnapshot,
} from './types.js';

const KAP_ERROR_MESSAGES: Record<string, string> = {
  NON_EMPTY_DATABASE: 'Target MongoDB database is not empty. Please create a fresh empty Atlas database.',
  LIVE_URI_FORBIDDEN: 'Refused to provision against the live KAP database URI.',
  PROTECTED_SHOP: 'Live KAP shop is protected; this action is forbidden.',
  REPLAY: 'Signed request was rejected due to replay protection (duplicate request ID).',
  SLUG_EXISTS: 'A shop with this slug already exists in KAP registry.',
  SHOP_NOT_FOUND: 'Shop was not found in KAP registry.',
  BAD_SIGNATURE: 'KAP rejected the RenderForge HMAC signature or timestamp.',
  ATLAS_FORBIDDEN_IN_NON_PROD: 'KAP refused an Atlas URI while running in non-production mode.',
};

function mapKapError(err: unknown): never {
  if (err instanceof ProductError) {
    const friendly = KAP_ERROR_MESSAGES[err.code];
    if (friendly) {
      throw new ProductError({
        product: err.product,
        statusCode: err.statusCode,
        code: err.code,
        message: friendly,
        retryable: err.retryable,
        cause: err,
      });
    }
  }
  throw err;
}

export class KapProductAdapter implements ProductAdapter {
  public readonly product = 'kap' as const;
  private readonly client: ProductHttpClient;

  constructor(opts: { baseUrl: string; secret: string; fetchImpl?: FetchLike }) {
    this.client = new ProductHttpClient({
      product: 'kap',
      baseUrl: opts.baseUrl,
      secret: opts.secret,
      fetchImpl: opts.fetchImpl,
    });
  }

  public async health(ctx: ActorCtx): Promise<{ ok: boolean; latencyMs: number }> {
    const start = Date.now();
    try {
      const res = await this.client.request<{ ok: boolean }>({
        method: 'GET',
        pathWithQuery: '/internal/panel/health',
        ctx,
      });
      return { ok: Boolean(res.ok), latencyMs: Date.now() - start };
    } catch (err) {
      mapKapError(err);
    }
  }

  public async listShops(ctx: ActorCtx): Promise<ShopSnapshot[]> {
    try {
      const res = await this.client.request<{ shops: ShopSnapshot[] }>({
        method: 'GET',
        pathWithQuery: '/internal/panel/shops',
        ctx,
      });
      return res.shops;
    } catch (err) {
      mapKapError(err);
    }
  }

  public async getShop(externalId: string, ctx: ActorCtx): Promise<ShopLiveStats> {
    try {
      return await this.client.request<ShopLiveStats>({
        method: 'GET',
        pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}`,
        ctx,
      });
    } catch (err) {
      mapKapError(err);
    }
  }

  public async createShop(input: CreateShopInput, ctx: ActorCtx): Promise<CreateShopResult> {
    // Explicitly pick allowed onboarding fields — NEVER forward CNIC to KAP
    const payload: CreateShopInput = {
      ...(input.panelShopId ? { panelShopId: input.panelShopId } : {}),
      slug: input.slug,
      companyName: input.companyName,
      ownerName: input.ownerName,
      ownerEmail: input.ownerEmail,
      ownerPhone: input.ownerPhone,
      logoUrl: input.logoUrl,
      ...(input.mongoUri !== undefined ? { mongoUri: input.mongoUri } : {}),
      planSlug: input.planSlug,
      limits: input.limits,
      status: input.status,
      paidUntil: input.paidUntil,
    };

    try {
      return await this.client.request<CreateShopResult>({
        method: 'POST',
        pathWithQuery: '/internal/panel/shops',
        body: payload,
        ctx,
      });
    } catch (err) {
      mapKapError(err);
    }
  }

  public async pushState(
    externalId: string,
    state: DesiredShopState,
    ctx: ActorCtx
  ): Promise<void> {
    try {
      await this.client.request<void>({
        method: 'PUT',
        pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}/state`,
        body: state,
        ctx,
      });
    } catch (err) {
      mapKapError(err);
    }
  }

  public async resetOwnerPassword(
    externalId: string,
    ctx: ActorCtx
  ): Promise<{ temporaryPassword: string }> {
    try {
      return await this.client.request<{ temporaryPassword: string }>({
        method: 'POST',
        pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}/reset-owner-password`,
        body: {},
        ctx,
      });
    } catch (err) {
      mapKapError(err);
    }
  }
}

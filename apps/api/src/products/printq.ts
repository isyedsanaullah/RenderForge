import { ProductHttpClient, type FetchLike } from './http.js';
import type {
  ActorCtx,
  CreateShopInput,
  CreateShopResult,
  DesiredShopState,
  PrintQAgentSnapshot,
  ProductAdapter,
  ShopLiveStats,
  ShopSnapshot,
} from './types.js';

export class PrintqProductAdapter implements ProductAdapter {
  public readonly product = 'printq' as const;
  private readonly client: ProductHttpClient;

  constructor(opts: { baseUrl: string; secret: string; fetchImpl?: FetchLike }) {
    this.client = new ProductHttpClient({
      product: 'printq',
      baseUrl: opts.baseUrl,
      secret: opts.secret,
      fetchImpl: opts.fetchImpl,
    });
  }

  public async health(ctx: ActorCtx): Promise<{ ok: boolean; latencyMs: number }> {
    const start = Date.now();
    const res = await this.client.request<{ ok: boolean }>({
      method: 'GET',
      pathWithQuery: '/internal/panel/health',
      ctx,
    });
    return { ok: Boolean(res.ok), latencyMs: Date.now() - start };
  }

  public async listShops(ctx: ActorCtx): Promise<ShopSnapshot[]> {
    const res = await this.client.request<{ shops: ShopSnapshot[] }>({
      method: 'GET',
      pathWithQuery: '/internal/panel/shops',
      ctx,
    });
    return res.shops;
  }

  public async getShop(externalId: string, ctx: ActorCtx): Promise<ShopLiveStats> {
    return this.client.request<ShopLiveStats>({
      method: 'GET',
      pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}`,
      ctx,
    });
  }

  public async createShop(input: CreateShopInput, ctx: ActorCtx): Promise<CreateShopResult> {
    return this.client.request<CreateShopResult>({
      method: 'POST',
      pathWithQuery: '/internal/panel/shops',
      body: input,
      ctx,
    });
  }

  public async pushState(
    externalId: string,
    state: DesiredShopState,
    ctx: ActorCtx
  ): Promise<void> {
    await this.client.request<void>({
      method: 'PUT',
      pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}/state`,
      body: state,
      ctx,
    });
  }

  public async resetOwnerPassword(
    externalId: string,
    ctx: ActorCtx
  ): Promise<{ temporaryPassword: string }> {
    return this.client.request<{ temporaryPassword: string }>({
      method: 'POST',
      pathWithQuery: `/internal/panel/shops/${encodeURIComponent(externalId)}/reset-owner-password`,
      body: {},
      ctx,
    });
  }

  public async listAgents(ctx: ActorCtx): Promise<PrintQAgentSnapshot[]> {
    const res = await this.client.request<{ agents: PrintQAgentSnapshot[] }>({
      method: 'GET',
      pathWithQuery: '/internal/panel/agents',
      ctx,
    });
    return res.agents;
  }
}

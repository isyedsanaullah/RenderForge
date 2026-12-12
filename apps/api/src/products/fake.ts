import crypto from 'node:crypto';
import {
  ProductError,
  type ActorCtx,
  type CreateShopInput,
  type CreateShopResult,
  type DesiredShopState,
  type PrintQAgentSnapshot,
  type ProductAdapter,
  type ProductKey,
  type ShopLiveStats,
  type ShopSnapshot,
} from './types.js';

export class FakeProductAdapter implements ProductAdapter {
  public readonly product: ProductKey;
  public healthy = true;
  public failNextPush = false;
  public readonly shops = new Map<string, ShopSnapshot>();
  public readonly stats = new Map<string, ShopLiveStats>();
  public readonly pushedStates: Array<{ externalId: string; state: DesiredShopState }> = [];
  public agents: PrintQAgentSnapshot[] = [];

  constructor(product: ProductKey = 'kap', initialShops: ShopSnapshot[] = []) {
    this.product = product;
    for (const shop of initialShops) {
      this.shops.set(shop.externalId, shop);
    }
  }

  public async health(_ctx: ActorCtx): Promise<{ ok: boolean; latencyMs: number }> {
    void _ctx;
    if (!this.healthy) {
      throw new ProductError({
        product: this.product,
        code: 'PRODUCT_UNREACHABLE',
        message: 'Simulated product offline',
        retryable: true,
      });
    }
    return { ok: true, latencyMs: 5 };
  }

  public async listShops(_ctx: ActorCtx): Promise<ShopSnapshot[]> {
    void _ctx;
    return Array.from(this.shops.values());
  }

  public async getShop(externalId: string, _ctx: ActorCtx): Promise<ShopLiveStats> {
    void _ctx;
    const found = this.shops.get(externalId);
    if (!found) {
      throw new ProductError({
        product: this.product,
        statusCode: 404,
        code: 'SHOP_NOT_FOUND',
        message: `Shop ${externalId} not found`,
        retryable: false,
      });
    }
    return (
      this.stats.get(externalId) ?? {
        usersCount: 1,
        catalogOrOrdersCount: 0,
        salesLast30Days: 0,
        lastActivityAt: null,
      }
    );
  }

  public async createShop(input: CreateShopInput, _ctx: ActorCtx): Promise<CreateShopResult> {
    void _ctx;
    for (const existing of this.shops.values()) {
      if (existing.slug === input.slug) {
        throw new ProductError({
          product: this.product,
          statusCode: 409,
          code: 'SLUG_CONFLICT',
          message: `Slug ${input.slug} already exists`,
          retryable: false,
        });
      }
    }

    const externalId = input.slug;
    this.shops.set(externalId, {
      externalId,
      slug: input.slug,
      name: input.companyName,
      ownerEmail: input.ownerEmail,
      status: input.status,
      planSlug: input.planSlug,
      isProtected: false,
    });

    const temporaryPassword = `Tmp-${crypto.randomBytes(6).toString('hex')}`;
    const loginUrl =
      this.product === 'kap'
        ? `https://${input.slug}.kap.renderforge.pk/login`
        : `https://printq.local/${input.slug}/login`;

    return { externalId, loginUrl, temporaryPassword };
  }

  public async pushState(
    externalId: string,
    state: DesiredShopState,
    _ctx: ActorCtx
  ): Promise<void> {
    void _ctx;
    if (this.failNextPush) {
      this.failNextPush = false;
      throw new ProductError({
        product: this.product,
        statusCode: 503,
        code: 'PUSH_FAILED',
        message: 'Simulated push failure',
        retryable: true,
      });
    }

    const found = this.shops.get(externalId);
    if (!found) {
      throw new ProductError({
        product: this.product,
        statusCode: 404,
        code: 'SHOP_NOT_FOUND',
        message: `Shop ${externalId} not found`,
        retryable: false,
      });
    }

    this.shops.set(externalId, {
      ...found,
      status: state.status,
      planSlug: state.planSlug,
    });
    this.pushedStates.push({ externalId, state });
  }

  public async resetOwnerPassword(
    externalId: string,
    _ctx: ActorCtx
  ): Promise<{ temporaryPassword: string }> {
    void _ctx;
    const found = this.shops.get(externalId);
    if (!found) {
      throw new ProductError({
        product: this.product,
        statusCode: 404,
        code: 'SHOP_NOT_FOUND',
        message: `Shop ${externalId} not found`,
        retryable: false,
      });
    }
    if (found.isProtected) {
      throw new ProductError({
        product: this.product,
        statusCode: 403,
        code: 'PROTECTED_SHOP',
        message: 'Cannot reset password of a protected live shop',
        retryable: false,
      });
    }
    return { temporaryPassword: `Rst-${crypto.randomBytes(6).toString('hex')}` };
  }

  public async listAgents(_ctx: ActorCtx): Promise<PrintQAgentSnapshot[]> {
    void _ctx;
    return [...this.agents];
  }
}

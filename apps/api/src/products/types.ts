export type ProductKey = 'kap' | 'printq';
export type ProductShopStatus = 'pending' | 'active' | 'suspended' | 'archived';

export interface ActorCtx {
  requestId: string;
  actor: 'admin' | 'system';
}

export interface CreateShopInput {
  panelShopId?: string;
  slug: string;
  companyName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPhone: string;
  logoUrl: string;
  mongoUri?: string;
  planSlug: string;
  limits: Record<string, number>;
  status: 'active' | 'pending';
  paidUntil: string | null;
}

export interface CreateShopResult {
  externalId: string;
  loginUrl: string;
  temporaryPassword: string;
}

export interface DesiredShopState {
  status: ProductShopStatus;
  statusReason: string | null;
  planSlug: string;
  limits: Record<string, number>;
  paidUntil: string | null;
}

export interface ShopSnapshot {
  externalId: string;
  slug: string;
  name: string;
  ownerEmail: string;
  status: ProductShopStatus;
  planSlug: string | null;
  isProtected: boolean;
  dbLabel?: string | null;
}

export interface ShopLiveStats {
  usersCount: number;
  catalogOrOrdersCount: number;
  salesLast30Days: number;
  lastActivityAt: string | null;
}

export interface PrintQAgentSnapshot {
  id: string;
  shopExternalId: string;
  shopName: string;
  hostname: string;
  status: 'online' | 'offline';
  lastSeenAt: string | null;
  version?: string;
}

export class ProductError extends Error {
  public readonly product: ProductKey;
  public readonly statusCode?: number;
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(opts: {
    product: ProductKey;
    statusCode?: number;
    code: string;
    message: string;
    retryable: boolean;
    cause?: unknown;
  }) {
    super(opts.message, opts.cause !== undefined ? { cause: opts.cause } : undefined);
    this.name = 'ProductError';
    this.product = opts.product;
    this.statusCode = opts.statusCode;
    this.code = opts.code;
    this.retryable = opts.retryable;
  }
}

export interface ProductAdapter {
  readonly product: ProductKey;
  health(ctx: ActorCtx): Promise<{ ok: boolean; latencyMs: number }>;
  listShops(ctx: ActorCtx): Promise<ShopSnapshot[]>;
  getShop(externalId: string, ctx: ActorCtx): Promise<ShopLiveStats>;
  createShop(input: CreateShopInput, ctx: ActorCtx): Promise<CreateShopResult>;
  pushState(externalId: string, state: DesiredShopState, ctx: ActorCtx): Promise<void>;
  resetOwnerPassword(
    externalId: string,
    ctx: ActorCtx
  ): Promise<{ temporaryPassword: string }>;
  listAgents?(ctx: ActorCtx): Promise<PrintQAgentSnapshot[]>;
}

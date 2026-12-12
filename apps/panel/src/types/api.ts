export type ProductKey = 'kap' | 'printq';
export type ShopStatus =
  | 'provisioning'
  | 'pending'
  | 'trial'
  | 'active'
  | 'suspended'
  | 'archived';

export interface PlanDto {
  id: string;
  product: ProductKey;
  slug: string;
  name: string;
  pricePaisa: number;
  billingCycle: 'monthly' | 'yearly';
  limits: Record<string, number>;
  isActive: boolean;
}

export interface ShopDto {
  id: string;
  product: ProductKey;
  externalId: string | null;
  slug: string;
  name: string;
  ownerName: string | null;
  ownerCnicMasked: string | null;
  hasCnic: boolean;
  ownerPhone: string | null;
  ownerEmail: string;
  logoUrl: string | null;
  status: ShopStatus;
  statusReason: string | null;
  planId: string | null;
  plan: PlanDto | null;
  trialEndsAt: string | null;
  paidUntil: string | null;
  isProtected: boolean;
  syncState: 'ok' | 'pending' | 'error';
  lastSyncError: string | null;
  lastSyncedAt: string | null;
  dbLabel: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ShopLiveStatsDto {
  usersCount: number;
  catalogOrOrdersCount: number;
  salesLast30Days: number;
  lastActivityAt: string | null;
}

export interface PaymentDto {
  id: string;
  invoiceNo: string;
  shopId: string;
  amountPaisa: number;
  method: 'cash' | 'jazzcash' | 'easypaisa' | 'bank' | 'raast' | 'other';
  reference: string | null;
  periodFrom: string;
  periodTo: string;
  notes: string | null;
  recordedBy: string;
  voidedAt: string | null;
  voidReason: string | null;
  voidedBy: string | null;
  createdAt: string;
  shop: {
    id: string;
    product: ProductKey;
    slug: string;
    name: string;
    ownerName: string | null;
    ownerPhone: string | null;
    ownerEmail: string;
    logoUrl: string | null;
  };
}

export interface DashboardShopAlertDto {
  id: string;
  product: ProductKey;
  slug: string;
  name: string;
  ownerPhone: string | null;
  ownerCnicMasked: string | null;
  logoUrl: string | null;
  status: ShopStatus;
  paidUntil: string | null;
  syncState: 'ok' | 'pending' | 'error';
  lastSyncError: string | null;
}

export interface ProductHealthDto {
  product: ProductKey;
  configured: boolean;
  status: 'healthy' | 'offline' | 'not_connected';
  latencyMs: number | null;
}

export interface DashboardDto {
  totalShops: number;
  countsByProductAndStatus: Record<string, Record<string, number>>;
  collectedThisMonthPaisa: number;
  expiringSoon: DashboardShopAlertDto[];
  overdue: DashboardShopAlertDto[];
  syncErrors: DashboardShopAlertDto[];
  products: ProductHealthDto[];
}

export interface PrintqAgentDto {
  id: string;
  shopExternalId: string;
  shopName: string;
  hostname: string;
  status: 'online' | 'offline';
  lastSeenAt: string | null;
  version?: string;
}

export interface AuditRowDto {
  id: number;
  actor: 'admin' | 'system';
  adminId: string | null;
  action: string;
  shopId: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  requestId: string | null;
  createdAt: string;
}

// Tipe bersama antara server dan client

export type Platform = "SHOPEE" | "TIKTOK";

export type OrderStatus =
  | "UNPAID"
  | "READY_TO_SHIP"
  | "SHIPPED"
  | "COMPLETED"
  | "CANCELLED";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  UNPAID: "Belum Dibayar",
  READY_TO_SHIP: "Siap Dikirim",
  SHIPPED: "Dikirim",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan",
};

export type NotificationType =
  | "NEW_ORDER"
  | "LOW_STOCK"
  | "SYNC_INFO"
  | "SYNC_ERROR"
  | "SYSTEM";

export const NOTIFICATION_TYPE_LABEL: Record<NotificationType, string> = {
  NEW_ORDER: "Pesanan Baru",
  LOW_STOCK: "Stok Menipis",
  SYNC_INFO: "Sinkronisasi",
  SYNC_ERROR: "Galat Sinkronisasi",
  SYSTEM: "Sistem",
};

export interface OrderItemDTO {
  id: string;
  productId: string | null;
  name: string;
  qty: number;
  unitPrice: number;
  unitCogs: number;
}

export interface OrderDTO {
  id: string;
  platform: Platform;
  orderRef: string;
  customerName: string;
  city: string;
  subtotal: number;
  shippingFee: number;
  shippingCost: number;
  adminFee: number;
  payout: number;
  cogs: number;
  profit: number;
  status: OrderStatus;
  note: string | null;
  orderDate: string;
  items: OrderItemDTO[];
}

export interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  category: string;
  cogs: number;
  priceShopee: number;
  priceTiktok: number;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
  sold30d?: number;
}

export interface DailySeriesPoint {
  date: string; // YYYY-MM-DD
  shopee: number;
  tiktok: number;
  orders: number;
}

export interface StatsResponse {
  period: string;
  kpi: {
    revenueToday: number;
    revenueTodayDelta: number; // % vs kemarin
    ordersToday: number;
    revenuePeriod: number;
    ordersPeriod: number;
    profitPeriod: number;
    marginPct: number;
    itemsSoldPeriod: number;
  };
  daily: DailySeriesPoint[];
  platformSplit: { shopee: number; tiktok: number };
  topProducts: { name: string; qty: number; revenue: number; profit: number }[];
  recentOrders: OrderDTO[];
  unreadNotifications: number;
  lastSyncAt: string | null;
  demoMode: boolean;
}

export interface ProfitRow {
  name: string;
  qty: number;
  revenue: number;
  adminFee: number;
  cogs: number;
  shippingCost: number;
  profit: number;
  marginPct: number;
}

export interface ProfitResponse {
  period: string;
  totals: {
    revenue: number;
    adminFee: number;
    cogs: number;
    shippingCost: number;
    shippingFee: number;
    profit: number;
    marginPct: number;
    orders: number;
    cancelledOrders: number;
  };
  byPlatform: {
    platform: Platform;
    orders: number;
    revenue: number;
    adminFee: number;
    profit: number;
  }[];
  byProduct: ProfitRow[];
  dailyProfit: { date: string; profit: number }[];
}

export interface IntegrationDTO {
  demoMode: boolean;
  shopee: {
    status: string;
    env: string;
    hasCredentials: boolean;
    partnerIdMasked: string | null;
    shopId: string | null;
    connectedAt: string | null;
  };
  tiktok: {
    status: string;
    hasCredentials: boolean;
    hasServiceId: boolean;
    appKeyMasked: string | null;
    shopId: string | null;
    connectedAt: string | null;
  };
  telegram: {
    enabled: boolean;
    hasBotToken: boolean;
    chatId: string | null;
  };
  autoSync: boolean;
  syncIntervalSec: number;
  lastSyncAt: string | null;
}

export interface FeeSettingDTO {
  shopeeFeePct: number;
  tiktokFeePct: number;
  shippingCost: number;
}

export interface SyncResult {
  ok: boolean;
  mode: "demo" | "live";
  newOrders: number;
  message: string;
  platforms?: string[];
}

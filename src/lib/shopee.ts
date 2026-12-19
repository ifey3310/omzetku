import crypto from "crypto";

/**
 * Client Shopee Open Platform (OpenAPI v2).
 * Dokumentasi resmi: https://open.shopee.com/documents
 *
 * Client ini NYATA dan siap dipakai begitu kredensial (partner_id, partner_key)
 * dari open.shopee.com sudah disetujui. Base URL live/sandbox bisa dipilih.
 */

export const SHOPEE_HOST_LIVE = "https://partner.shopeemobile.com";
export const SHOPEE_HOST_SANDBOX =
  "https://partner.test-stable.shopeemobile.com";

export interface ShopeeCredentials {
  partnerId: string;
  partnerKey: string;
  shopId?: string | null;
  accessToken?: string | null;
  env?: "live" | "sandbox";
}

function host(env?: string): string {
  return env === "live" ? SHOPEE_HOST_LIVE : SHOPEE_HOST_SANDBOX;
}

/**
 * Signature standar Shopee OpenAPI v2:
 * HMAC-SHA256(partner_key, partner_id + api_path + timestamp + access_token + body)
 */
export function shopeeSign(
  partnerKey: string,
  partnerId: string,
  path: string,
  timestamp: number,
  accessToken = "",
  body = ""
): string {
  const base = `${partnerId}${path}${timestamp}${accessToken}${body}`;
  return crypto.createHmac("sha256", partnerKey).update(base).digest("hex");
}

function publicPath(path: string): string {
  return path.split("?")[0];
}

/** Tautan otorisasi toko: buka di browser, login Shopee, toko punya izin ke aplikasi. */
export function buildShopeeAuthUrl(
  cred: ShopeeCredentials,
  redirectUrl: string
): string {
  const path = "/api/v2/shop/auth_partner";
  const timestamp = Math.floor(Date.now() / 1000);
  const sign = shopeeSign(cred.partnerKey, cred.partnerId, path, timestamp);
  const url = new URL(path, host(cred.env));
  url.searchParams.set("partner_id", cred.partnerId);
  url.searchParams.set("timestamp", String(timestamp));
  url.searchParams.set("sign", sign);
  url.searchParams.set("redirect", redirectUrl);
  return url.toString();
}

async function shopeeRequest<T>(
  cred: ShopeeCredentials,
  path: string,
  options: {
    method?: "GET" | "POST";
    accessToken?: string;
    query?: Record<string, string | number | undefined>;
    body?: unknown;
  } = {}
): Promise<T> {
  const timestamp = Math.floor(Date.now() / 1000);
  const method = options.method ?? "GET";
  let bodyStr = "";
  if (options.body) bodyStr = JSON.stringify(options.body);
  const sign = shopeeSign(
    cred.partnerKey,
    cred.partnerId,
    publicPath(path),
    timestamp,
    options.accessToken ?? "",
    method === "POST" ? bodyStr : ""
  );

  const url = new URL(path, host(cred.env));
  url.searchParams.set("partner_id", cred.partnerId);
  url.searchParams.set("timestamp", String(timestamp));
  url.searchParams.set("sign", sign);
  if (options.accessToken) url.searchParams.set("access_token", options.accessToken);
  if (cred.shopId) url.searchParams.set("shop_id", cred.shopId);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && v !== null && v !== "")
        url.searchParams.set(k, String(v));
    }
  }

  const res = await fetch(url.toString(), {
    method,
    headers: { "Content-Type": "application/json" },
    body: method === "POST" && bodyStr ? bodyStr : undefined,
    signal: AbortSignal.timeout(20000),
  });

  const json = (await res.json().catch(() => null)) as
    | { error?: string; message?: string; response?: T }
    | null;
  if (!json) throw new Error("Shopee API: respons tidak dapat dibaca");
  if (json.error && json.error !== "") {
    throw new Error(`Shopee API ${json.error}: ${json.message ?? "unknown"}`);
  }
  return json.response as T;
}

/** Tukar auth_code (dari callback otorisasi) menjadi access_token. */
export async function shopeeGetTokenByCode(
  cred: ShopeeCredentials,
  code: string
): Promise<{ accessToken: string; refreshToken: string; shopId: string }> {
  const resp = await shopeeRequest<{
    access_token: string;
    refresh_token: string;
    shop_id: number;
  }>(cred, "/api/v2/auth/token/get", {
    method: "POST",
    body: { code, partner_id: Number(cred.partnerId), shop_id: cred.shopId ? Number(cred.shopId) : undefined },
  });
  return {
    accessToken: resp.access_token,
    refreshToken: resp.refresh_token,
    shopId: String(resp.shop_id),
  };
}

/** Refresh access token yang kedaluwarsa (umumnya 4 jam). */
export async function shopeeRefreshToken(
  cred: ShopeeCredentials,
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string }> {
  const resp = await shopeeRequest<{
    access_token: string;
    refresh_token: string;
  }>(cred, "/api/v2/auth/access_token/get", {
    method: "POST",
    body: {
      refresh_token: refreshToken,
      partner_id: Number(cred.partnerId),
      shop_id: cred.shopId ? Number(cred.shopId) : undefined,
    },
  });
  return { accessToken: resp.access_token, refreshToken: resp.refresh_token };
}

export interface ShopeeRawOrder {
  order_sn: string;
  order_status: string;
  create_time: number;
  items?: {
    item_name?: string;
    model_quantity_purchased?: number;
    model_original_price?: number;
  }[];
}

const SHOPEE_STATUS_MAP: Record<string, string> = {
  UNPAID: "UNPAID",
  TO_SHIP: "READY_TO_SHIP",
  SHIPPED: "SHIPPED",
  TO_CONFIRM_RECEIVE: "SHIPPED",
  IN_CANCEL: "CANCELLED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
};

/** Ambil daftar pesanan + detailnya dalam rentang waktu (epoch detik). */
export async function shopeeGetOrders(
  cred: ShopeeCredentials,
  range: { from: number; to: number }
): Promise<ShopeeRawOrder[]> {
  const listResp = await shopeeRequest<{
    order_list: { order_sn: string }[];
    more: boolean;
    next_cursor?: string;
  }>(cred, "/api/v2/order/get_order_list", {
    accessToken: cred.accessToken,
    query: {
      time_range_field: "create_time",
      time_from: range.from,
      time_to: range.to,
      page_size: 100,
    },
  });

  const sns = (listResp.order_list ?? []).map((o) => o.order_sn);
  if (sns.length === 0) return [];

  const detailResp = await shopeeRequest<{ order_list: ShopeeRawOrder[] }>(
    cred,
    "/api/v2/order/get_order_detail",
    {
      accessToken: cred.accessToken,
      query: {
        order_sn_list: sns.join(","),
        response_optional_fields: "buyer_user_id,item_list",
      },
    }
  );
  return detailResp.order_list ?? [];
}

export function mapShopeeStatus(status: string): string {
  return SHOPEE_STATUS_MAP[status] ?? "READY_TO_SHIP";
}

/** Update stok produk di Shopee (sinkronisasi stok dua arah). */
export async function shopeeUpdateStock(
  cred: ShopeeCredentials,
  itemId: string,
  modelId: string,
  stock: number
): Promise<void> {
  await shopeeRequest(cred, "/api/v2/product/update_stock", {
    method: "POST",
    accessToken: cred.accessToken,
    body: { stock_list: [{ item_id: Number(itemId), model_list: [{ model_id: Number(modelId), normal_stock: stock }] }] },
  });
}

/** Verifikasi signature webhook Shopee: sha256(partner_key, url+raw_body). */
export function verifyShopeeWebhook(
  partnerKey: string,
  url: string,
  rawBody: string,
  signature: string
): boolean {
  const expected = crypto
    .createHmac("sha256", partnerKey)
    .update(url + rawBody)
    .digest("hex");
  return expected === signature;
}

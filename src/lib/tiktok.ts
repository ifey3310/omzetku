import crypto from "crypto";

/**
 * Client TikTok Shop Open Platform — alur baru setelah merger Tokopedia.
 * Dokumentasi resmi: https://partner.tiktokshop.com/docv2
 *
 * Endpoint (alur 2024+, "docv2"):
 * - Otorisasi seller : https://services.tiktokshop.com/open/authorize?service_id=...
 * - Tukar kode token  : https://auth.tiktok-shops.com/api/v2/token/get
 * - Refresh token    : https://auth.tiktok-shops.com/api/v2/token/refresh
 * - API pesanan dll.  : https://open-api.tiktokshop.com/{kategori}/{versi}/{resource}
 *   (setiap panggilan ditandatangani HMAC-SHA256 dengan app_secret)
 */

export const TIKTOK_AUTH_BASE = "https://services.tiktokshop.com";
export const TIKTOK_TOKEN_BASE = "https://auth.tiktok-shops.com";
export const TIKTOK_API_BASE = "https://open-api.tiktokshop.com";

export interface TikTokCredentials {
  appKey: string;
  appSecret: string;
  accessToken?: string | null;
  shopCipher?: string | null;
}

/**
 * Tautan otorisasi TikTok Shop (alur baru).
 * Seller membuka tautan, login dengan akun utama, menyetujui akses, lalu
 * TikTok mengembalikan auth_code (?code=...) ke callback URL yang
 * didaftarkan di Partner Center.
 */
export function buildTikTokAuthUrl(
  cred: { serviceId: string },
  state = "omzetku"
): string {
  const url = new URL("/open/authorize", TIKTOK_AUTH_BASE);
  url.searchParams.set("service_id", cred.serviceId);
  url.searchParams.set("state", state);
  return url.toString();
}

// ---------------------------------------------------------------------------
// Tanda tangan permintaan (Sign) — wajib di semua panggilan API bisnis.
// Algoritma: HMAC-SHA256(app_secret, app_secret + path + params_terurut + body + app_secret)
// ---------------------------------------------------------------------------

export function tiktokSign(
  appSecret: string,
  path: string,
  params: Record<string, string>,
  body = ""
): string {
  const sorted = Object.keys(params)
    .filter((k) => k !== "sign" && k !== "access_token")
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join("");
  const toSign = `${appSecret}${path}${sorted}${body}${appSecret}`;
  return crypto.createHmac("sha256", appSecret).update(toSign).digest("hex");
}

interface TikTokEnvelope<T> {
  code?: number;
  message?: string;
  data?: T;
}

/** Panggil API bisnis TikTok Shop dengan tanda tangan otomatis. */
async function tiktokApi<T>(
  cred: TikTokCredentials,
  method: "GET" | "POST",
  path: string,
  opts: { query?: Record<string, string>; body?: unknown } = {}
): Promise<T> {
  const params: Record<string, string> = {
    ...(opts.query ?? {}),
    app_key: cred.appKey,
    timestamp: String(Math.floor(Date.now() / 1000)),
  };
  const bodyStr = opts.body !== undefined ? JSON.stringify(opts.body) : "";

  const url = new URL(path, TIKTOK_API_BASE);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("sign", tiktokSign(cred.appSecret, path, params, bodyStr));

  const res = await fetch(url.toString(), {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-tts-access-token": cred.accessToken ?? "",
    },
    body: method === "POST" ? bodyStr : undefined,
    signal: AbortSignal.timeout(20000),
  });

  const json = (await res.json().catch(() => null)) as TikTokEnvelope<T> | null;
  if (!json) throw new Error("TikTok API tidak merespons (coba lagi nanti)");
  if (json.code !== undefined && json.code !== 0) {
    throw new Error(`TikTok API ${json.code}: ${json.message ?? "unknown"}`);
  }
  return (json.data ?? ({} as T));
}

// ---------------------------------------------------------------------------
// OAuth 2.0
// ---------------------------------------------------------------------------

/** Tukar auth_code menjadi access_token (GET /api/v2/token/get). */
export async function tiktokGetTokenByCode(
  cred: Pick<TikTokCredentials, "appKey" | "appSecret">,
  code: string
): Promise<{
  accessToken: string;
  refreshToken: string;
}> {
  const url = new URL("/api/v2/token/get", TIKTOK_TOKEN_BASE);
  url.searchParams.set("app_key", cred.appKey);
  url.searchParams.set("app_secret", cred.appSecret);
  url.searchParams.set("grant_type", "authorized_code");
  url.searchParams.set("auth_code", code);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => null)) as
    | {
        code?: number;
        message?: string;
        data?: { access_token?: string; refresh_token?: string };
      }
    | null;

  if (!json?.data?.access_token || !json.data.refresh_token) {
    throw new Error(
      `TikTok OAuth gagal: ${json?.message ?? `kode ${json?.code ?? res.status}`}`
    );
  }
  return {
    accessToken: json.data.access_token,
    refreshToken: json.data.refresh_token,
  };
}

/** Refresh access token (access token umur 7 hari). */
export async function tiktokRefreshToken(
  cred: Pick<TikTokCredentials, "appKey" | "appSecret">,
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string }> {
  const url = new URL("/api/v2/token/refresh", TIKTOK_TOKEN_BASE);
  url.searchParams.set("app_key", cred.appKey);
  url.searchParams.set("app_secret", cred.appSecret);
  url.searchParams.set("grant_type", "refresh_token");
  url.searchParams.set("refresh_token", refreshToken);

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(20000),
  });
  const json = (await res.json().catch(() => null)) as
    | { code?: number; message?: string; data?: { access_token?: string; refresh_token?: string } }
    | null;
  if (!json?.data?.access_token || !json.data.refresh_token) {
    throw new Error(
      `TikTok refresh token gagal: ${json?.message ?? `kode ${json?.code ?? res.status}`}`
    );
  }
  return {
    accessToken: json.data.access_token,
    refreshToken: json.data.refresh_token,
  };
}

// ---------------------------------------------------------------------------
// API bisnis (versi 202309)
// ---------------------------------------------------------------------------

export interface TikTokShop {
  id?: string;
  name?: string;
  region?: string;
  shop_cipher?: string;
  status?: number;
}

/** Daftar toko yang sudah mengizinkan app kita (GET /authorization/202309/shops). */
export async function tiktokGetAuthorizedShops(
  cred: TikTokCredentials
): Promise<TikTokShop[]> {
  const data = await tiktokApi<Record<string, unknown> | TikTokShop[]>(
    cred,
    "GET",
    "/authorization/202309/shops"
  );
  // Bentuk resmi: { data: { shops: [...] } }. Beberapa versi memakai
  // seller_shops / global_shops — terima semuanya agar tahan perubahan.
  if (Array.isArray(data)) return data;
  for (const key of ["shops", "seller_shops", "global_shops"] as const) {
    const v = (data as Record<string, unknown>)?.[key];
    if (Array.isArray(v)) return v as TikTokShop[];
  }
  return [];
}

export interface TikTokRawOrder {
  id: string;
  status: string;
  create_time: number;
  buyer_info?: { name?: string };
  recipient_address?: { city?: string; region?: string };
  line_items?: {
    product_name?: string;
    quantity?: number;
    sale_price?: { amount?: number };
  }[];
}

const TIKTOK_STATUS_MAP: Record<string, string> = {
  UNPAID: "UNPAID",
  ON_HOLD: "READY_TO_SHIP",
  AWAITING_SHIPMENT: "READY_TO_SHIP",
  AWAITING_COLLECTION: "READY_TO_SHIP",
  PARTIALLY_SHIPPING: "SHIPPED",
  IN_TRANSIT: "SHIPPED",
  DELIVERED: "COMPLETED",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

export function mapTikTokStatus(status: string): string {
  return TIKTOK_STATUS_MAP[status] ?? "READY_TO_SHIP";
}

/** Cari pesanan dalam rentang waktu (epoch detik) — POST /order/202309/orders/search. */
export async function tiktokSearchOrders(
  cred: TikTokCredentials,
  range: { from: number; to: number }
): Promise<TikTokRawOrder[]> {
  if (!cred.shopCipher) {
    throw new Error("Shop cipher belum tersedia — ulangi otorisasi TikTok");
  }
  const data = await tiktokApi<{ orders?: TikTokRawOrder[] }>(
    cred,
    "POST",
    "/order/202309/orders/search",
    {
      query: { shop_cipher: cred.shopCipher },
      body: {
        create_time_ge: range.from,
        create_time_le: range.to,
        page_size: 50,
      },
    }
  );
  return data.orders ?? [];
}

/** Ambil detail pesanan (item & harga) — POST /order/202309/orders. */
export async function tiktokOrderDetail(
  cred: TikTokCredentials,
  orderIds: string[]
): Promise<TikTokRawOrder[]> {
  if (!cred.shopCipher) {
    throw new Error("Shop cipher belum tersedia — ulangi otorisasi TikTok");
  }
  const data = await tiktokApi<{ orders?: TikTokRawOrder[] }>(
    cred,
    "POST",
    "/order/202309/orders",
    {
      query: { shop_cipher: cred.shopCipher },
      body: { order_ids: orderIds },
    }
  );
  return data.orders ?? [];
}

/** Update stok produk di TikTok Shop — POST /product/202309/products/stocks. */
export async function tiktokUpdateStock(
  cred: TikTokCredentials,
  productId: string,
  stock: number
): Promise<void> {
  if (!cred.shopCipher) {
    throw new Error("Shop cipher belum tersedia — ulangi otorisasi TikTok");
  }
  await tiktokApi<unknown>(cred, "POST", "/product/202309/products/stocks", {
    query: { shop_cipher: cred.shopCipher },
    body: { product_id: productId, quantity: stock },
  });
}

/**
 * Verifikasi signature webhook TikTok Shop:
 * HMAC-SHA256(app_secret, raw_body) dikirim via header x-tts-signature.
 */
export function verifyTikTokWebhook(
  appSecret: string,
  rawBody: string,
  signature: string
): boolean {
  const expected = crypto
    .createHmac("sha256", appSecret)
    .update(rawBody)
    .digest("hex");
  return expected === signature;
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getIntegration } from "@/lib/seed";
import type { IntegrationDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

function mask(v: string | null | undefined): string | null {
  if (!v) return null;
  if (v.length <= 4) return "••••";
  return `${v.slice(0, 2)}••••${v.slice(-2)}`;
}

export async function GET() {
  const it = await getIntegration();
  const dto: IntegrationDTO = {
    demoMode: it.demoMode,
    shopee: {
      status: it.shopeeStatus,
      env: it.shopeeEnv,
      hasCredentials: Boolean(it.shopeePartnerId && it.shopeePartnerKey),
      partnerIdMasked: mask(it.shopeePartnerId),
      shopId: it.shopeeShopId,
      connectedAt: it.shopeeConnectedAt?.toISOString() ?? null,
    },
    tiktok: {
      status: it.tiktokStatus,
      hasCredentials: Boolean(it.tiktokAppKey && it.tiktokAppSecret),
      hasServiceId: Boolean(it.tiktokServiceId),
      appKeyMasked: mask(it.tiktokAppKey),
      shopId: it.tiktokShopId,
      connectedAt: it.tiktokConnectedAt?.toISOString() ?? null,
    },
    telegram: {
      enabled: it.telegramEnabled,
      hasBotToken: Boolean(it.telegramBotToken),
      chatId: it.telegramChatId,
    },
    autoSync: it.autoSync,
    syncIntervalSec: it.syncIntervalSec,
    lastSyncAt: it.lastSyncAt?.toISOString() ?? null,
  };
  return NextResponse.json(dto);
}

/** Simpan kredensial & pengaturan integrasi. Kredensial lama dipertahankan bila field kosong. */
export async function PUT(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    demoMode?: boolean;
    shopee?: {
      partnerId?: string;
      partnerKey?: string;
      shopId?: string;
      env?: "live" | "sandbox";
      disconnect?: boolean;
    };
    tiktok?: {
      appKey?: string;
      appSecret?: string;
      serviceId?: string;
      shopId?: string;
      disconnect?: boolean;
    };
    telegram?: {
      botToken?: string;
      chatId?: string;
      enabled?: boolean;
    };
    autoSync?: boolean;
    syncIntervalSec?: number;
  } | null;

  if (!body) {
    return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (typeof body.demoMode === "boolean") data.demoMode = body.demoMode;
  if (typeof body.autoSync === "boolean") data.autoSync = body.autoSync;
  if (typeof body.syncIntervalSec === "number")
    data.syncIntervalSec = Math.min(3600, Math.max(10, Math.round(body.syncIntervalSec)));

  if (body.shopee) {
    if (body.shopee.partnerId) data.shopeePartnerId = body.shopee.partnerId.trim();
    if (body.shopee.partnerKey) data.shopeePartnerKey = body.shopee.partnerKey.trim();
    if (body.shopee.shopId !== undefined) data.shopeeShopId = body.shopee.shopId.trim() || null;
    if (body.shopee.env) data.shopeeEnv = body.shopee.env;
    if (body.shopee.disconnect) {
      data.shopeeStatus = "disconnected";
      data.shopeeAccessToken = null;
      data.shopeeRefreshToken = null;
      data.shopeeCode = null;
      data.shopeeConnectedAt = null;
    } else if (body.shopee.partnerId && body.shopee.partnerKey) {
      data.shopeeStatus = "disconnected"; // menunggu otorisasi toko
    }
  }

  if (body.tiktok) {
    if (body.tiktok.appKey) data.tiktokAppKey = body.tiktok.appKey.trim();
    if (body.tiktok.appSecret) data.tiktokAppSecret = body.tiktok.appSecret.trim();
    if (body.tiktok.serviceId) data.tiktokServiceId = body.tiktok.serviceId.trim();
    if (body.tiktok.shopId !== undefined) data.tiktokShopId = body.tiktok.shopId.trim() || null;
    if (body.tiktok.disconnect) {
      data.tiktokStatus = "disconnected";
      data.tiktokAccessToken = null;
      data.tiktokRefreshToken = null;
      data.tiktokCode = null;
      data.tiktokShopCipher = null;
      data.tiktokConnectedAt = null;
    } else if (body.tiktok.appKey && body.tiktok.appSecret) {
      data.tiktokStatus = "disconnected"; // menunggu otorisasi toko
    }
  }

  if (body.telegram) {
    if (body.telegram.botToken) data.telegramBotToken = body.telegram.botToken.trim();
    if (body.telegram.chatId !== undefined) data.telegramChatId = body.telegram.chatId.trim() || null;
    if (typeof body.telegram.enabled === "boolean") data.telegramEnabled = body.telegram.enabled;
  }

  await db.integration.update({ where: { id: "main" }, data });
  return NextResponse.json({ ok: true });
}

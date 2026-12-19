import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getFeeConfig } from "@/lib/seed";
import type { FeeSettingDTO } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const cfg = await getFeeConfig();
  return NextResponse.json(cfg satisfies FeeSettingDTO);
}

/** Simpan pengaturan fee marketplace & ongkir. */
export async function PUT(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as Partial<FeeSettingDTO> | null;
  if (!body) {
    return NextResponse.json({ error: "Data tidak valid" }, { status: 400 });
  }

  const data: Record<string, number> = {};
  if (typeof body.shopeeFeePct === "number")
    data.shopeeFeePct = Math.min(100, Math.max(0, body.shopeeFeePct));
  if (typeof body.tiktokFeePct === "number")
    data.tiktokFeePct = Math.min(100, Math.max(0, body.tiktokFeePct));
  if (typeof body.shippingCost === "number")
    data.shippingCost = Math.max(0, body.shippingCost);

  const updated = await db.feeSetting.update({ where: { id: "main" }, data });
  return NextResponse.json({
    shopeeFeePct: updated.shopeeFeePct,
    tiktokFeePct: updated.tiktokFeePct,
    shippingCost: updated.shippingCost,
  } satisfies FeeSettingDTO);
}

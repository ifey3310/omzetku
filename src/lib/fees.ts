import type { Platform } from "./types";

export interface FeeConfig {
  shopeeFeePct: number;
  tiktokFeePct: number;
  shippingCost: number;
}

export interface OrderCalcInput {
  platform: Platform;
  subtotal: number; // harga jual barang
  shippingFee?: number; // ongkir dibayar pembeli (0 jika program gratis ongkir)
  cogs: number; // total modal barang
  feeConfig: FeeConfig;
}

export interface OrderCalcResult {
  subtotal: number;
  shippingFee: number;
  shippingCost: number;
  adminFee: number;
  payout: number;
  cogs: number;
  profit: number;
}

/**
 * Kalkulasi uang masuk & profit sebuah pesanan.
 * payout = subtotal + ongkirPembeli - feeMarketplace
 * profit = payout - modal - ongkirDitanggungPenjual
 * Fee persentase hanya mengenai harga barang (bukan ongkir).
 */
export function calcOrder(input: OrderCalcInput): OrderCalcResult {
  const { platform, subtotal, cogs, feeConfig } = input;
  const shippingFee = input.shippingFee ?? 0;
  const feePct =
    platform === "SHOPEE" ? feeConfig.shopeeFeePct : feeConfig.tiktokFeePct;
  const adminFee = Math.round((subtotal * feePct) / 100);
  const payout = Math.round(subtotal + shippingFee - adminFee);
  const profit = payout - cogs - feeConfig.shippingCost;
  return {
    subtotal: Math.round(subtotal),
    shippingFee: Math.round(shippingFee),
    shippingCost: feeConfig.shippingCost,
    adminFee,
    payout,
    cogs: Math.round(cogs),
    profit,
  };
}

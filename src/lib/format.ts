import { format, formatDistanceToNow } from "date-fns";
import { id as localeId } from "date-fns/locale";

const idr = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const num = new Intl.NumberFormat("id-ID");

export function formatIDR(value: number): string {
  return idr.format(Math.round(value));
}

export function formatIDRCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `Rp ${(value / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} jt`;
  }
  if (Math.abs(value) >= 1_000) {
    return `Rp ${(value / 1_000).toLocaleString("id-ID", {
      maximumFractionDigits: 0,
    })} rb`;
  }
  return `Rp ${num.format(Math.round(value))}`;
}

export function formatNumber(value: number): string {
  return num.format(value);
}

export function formatPct(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatDateTime(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return format(date, "d MMM yyyy · HH:mm", { locale: localeId });
}

export function formatDate(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return format(date, "d MMM yyyy", { locale: localeId });
}

export function formatTimeAgo(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return formatDistanceToNow(date, { locale: localeId, addSuffix: true });
}

export const PLATFORM_LABEL: Record<string, string> = {
  SHOPEE: "Shopee",
  TIKTOK: "TikTok Shop",
};

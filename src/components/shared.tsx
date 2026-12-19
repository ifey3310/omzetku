"use client";

import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import type { LucideIcon } from "lucide-react";
import type { OrderStatus } from "@/lib/types";
import { ORDER_STATUS_LABEL } from "@/lib/types";

export const SHOPEE_COLOR = "#F97316";
export const TIKTOK_COLOR = "#F43F5E";

export function PlatformBadge({ platform }: { platform: string }) {
  const isShopee = platform === "SHOPEE";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        isShopee
          ? "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300"
          : "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300"
      )}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: isShopee ? SHOPEE_COLOR : TIKTOK_COLOR }}
        aria-hidden
      />
      {isShopee ? "Shopee" : "TikTok Shop"}
    </span>
  );
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  UNPAID: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  READY_TO_SHIP: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  SHIPPED: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300",
  COMPLETED: "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  CANCELLED: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        STATUS_STYLE[status] ?? STATUS_STYLE.COMPLETED
      )}
    >
      {ORDER_STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function StatCard({
  title,
  value,
  sub,
  icon: Icon,
  tone = "default",
  delta,
}: {
  title: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  tone?: "default" | "positive" | "warning";
  delta?: number;
}) {
  return (
    <Card>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground sm:text-sm">{title}</p>
            <p
              className={cn(
                "mt-1.5 truncate text-xl font-bold tabular-nums sm:text-2xl",
                tone === "positive" && "text-emerald-600 dark:text-emerald-400",
                tone === "warning" && "text-amber-600 dark:text-amber-400"
              )}
            >
              {value}
            </p>
            {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
            {typeof delta === "number" && (
              <p
                className={cn(
                  "mt-1 text-xs font-medium",
                  delta >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                )}
              >
                {delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(1)}% vs kemarin
              </p>
            )}
          </div>
          <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
            <Icon className="h-5 w-5" aria-hidden />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2 sm:pb-4">
        <div>
          <CardTitle className="text-base sm:text-lg">{title}</CardTitle>
          {description && (
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{description}</p>
          )}
        </div>
        {action}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function LoadingRows({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed py-12 text-center">
      <Icon className="h-8 w-8 text-muted-foreground" aria-hidden />
      <p className="font-medium">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

export function ModeBadge({ demoMode }: { demoMode: boolean }) {
  return (
    <Badge variant={demoMode ? "secondary" : "default"} className="font-medium">
      {demoMode ? "Mode Demo" : "Mode Live"}
    </Badge>
  );
}

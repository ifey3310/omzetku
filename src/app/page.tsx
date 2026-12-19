"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Bell,
  Boxes,
  LayoutDashboard,
  PlugZap,
  RefreshCw,
  ShoppingBag,
  Store,
  Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeBadge } from "@/components/shared";
import { DashboardView } from "@/components/views/dashboard";
import { OrdersView } from "@/components/views/orders";
import { ProductsView } from "@/components/views/products";
import { ProfitView } from "@/components/views/profit";
import { NotificationsView } from "@/components/views/notifications";
import { SettingsView } from "@/components/views/settings";
import { formatTimeAgo } from "@/lib/format";
import type { IntegrationDTO, SyncResult } from "@/lib/types";
import { cn } from "@/lib/utils";

type TabKey =
  | "dashboard"
  | "orders"
  | "stock"
  | "profit"
  | "notifications"
  | "integration";

const NAV: { key: TabKey; label: string; icon: typeof Bell }[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "orders", label: "Pesanan", icon: ShoppingBag },
  { key: "stock", label: "Stok", icon: Boxes },
  { key: "profit", label: "Profit", icon: Wallet },
  { key: "notifications", label: "Notifikasi", icon: Bell },
  { key: "integration", label: "Integrasi", icon: PlugZap },
];

const VALID_TABS = NAV.map((n) => n.key);

export default function Page() {
  const [tab, setTab] = useState<TabKey>("dashboard");
  const [syncing, setSyncing] = useState(false);
  const queryClient = useQueryClient();
  const syncInFlight = useRef(false);

  // Ambil tab awal dari URL (mis. kembali dari otorisasi marketplace)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("tab") as TabKey | null;
    if (t && VALID_TABS.includes(t)) setTab(t);

    const msg = params.get("msg");
    if (msg) {
      const shopee = params.get("shopee");
      const tiktok = params.get("tiktok");
      const ok = shopee === "ok" || tiktok === "ok";
      if (ok) toast.success(msg);
      else toast.error(msg);
      // Bersihkan query string tanpa reload
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const { data: integ } = useQuery<IntegrationDTO>({
    queryKey: ["integration"],
    queryFn: async () => {
      const res = await fetch("/api/integration");
      if (!res.ok) throw new Error("Gagal memuat integrasi");
      return res.json();
    },
    refetchInterval: 30000,
  });

  const { data: unreadData } = useQuery<{ unread: number }>({
    queryKey: ["unread"],
    queryFn: async () => {
      const res = await fetch("/api/notifications");
      if (!res.ok) throw new Error("Gagal memuat notifikasi");
      return res.json();
    },
    refetchInterval: 10000,
  });

  const runSync = useCallback(
    async (silent = false) => {
      if (syncInFlight.current) return;
      syncInFlight.current = true;
      setSyncing(true);
      try {
        const res = await fetch("/api/sync/run", { method: "POST" });
        const json = (await res.json().catch(() => null)) as SyncResult | null;
        if (!json) return;
        if (json.newOrders > 0) {
          const names = (json.platforms ?? [])
            .map((p) => (p === "SHOPEE" ? "Shopee" : "TikTok Shop"))
            .join(" & ");
          toast.success(
            `${json.newOrders} pesanan baru masuk dari ${names}. Data diperbarui otomatis.`
          );
          queryClient.invalidateQueries({ queryKey: ["stats"] });
          queryClient.invalidateQueries({ queryKey: ["orders"] });
          queryClient.invalidateQueries({ queryKey: ["products"] });
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
          queryClient.invalidateQueries({ queryKey: ["unread"] });
          queryClient.invalidateQueries({ queryKey: ["profit"] });
        } else if (!silent && json.mode === "live" && json.message) {
          toast.info(json.message);
        }
      } finally {
        syncInFlight.current = false;
        setSyncing(false);
      }
    },
    [queryClient]
  );

  // Sinkronisasi otomatis berjalan di latar belakang
  useEffect(() => {
    const intervalSec = integ?.syncIntervalSec ?? 30;
    const enabled = integ?.autoSync ?? true;
    if (!enabled) return;
    const id = setInterval(() => void runSync(true), intervalSec * 1000);
    return () => clearInterval(id);
  }, [integ?.syncIntervalSec, integ?.autoSync, runSync]);

  const unread = unreadData?.unread ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-muted/30 dark:bg-background">
      <div className="flex flex-1">
        {/* Sidebar desktop */}
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-background lg:flex">
          <div className="flex items-center gap-2 px-5 py-5">
            <div className="rounded-xl bg-emerald-600 p-2 text-white">
              <Store className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <p className="text-base font-bold leading-tight">OmzetKu</p>
              <p className="text-xs text-muted-foreground">Shopee & TikTok Shop</p>
            </div>
          </div>
          <nav className="flex-1 space-y-1 px-3" aria-label="Navigasi utama">
            {NAV.map((item) => (
              <button
                key={item.key}
                onClick={() => setTab(item.key)}
                aria-current={tab === item.key ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  tab === item.key
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex-1 text-left">{item.label}</span>
                {item.key === "notifications" && unread > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-bold text-white">
                    {unread}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <div className="border-t p-4 text-xs text-muted-foreground">
            <ModeBadge demoMode={integ?.demoMode ?? true} />
            <p className="mt-2">
              {integ?.demoMode
                ? "Sedang memakai data contoh — hubungkan tokomu kapan saja."
                : "Tersambung ke marketplace aslimu."}
            </p>
          </div>
        </aside>

        {/* Kolom konten */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 border-b bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2">
              <div className="flex items-center gap-2 lg:hidden">
                <div className="rounded-lg bg-emerald-600 p-1.5 text-white">
                  <Store className="h-4 w-4" aria-hidden />
                </div>
                <div>
                  <p className="text-sm font-bold leading-none">OmzetKu</p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {integ?.demoMode ? "Mode Demo" : "Mode Live"}
                  </p>
                </div>
              </div>
              <p className="hidden text-sm text-muted-foreground lg:block">
                {integ?.lastSyncAt
                  ? `Sinkron terakhir ${formatTimeAgo(integ.lastSyncAt)}`
                  : "Belum pernah sinkronisasi"}
              </p>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void runSync()}
                  disabled={syncing}
                >
                  <RefreshCw
                    className={cn("h-4 w-4", syncing && "animate-spin")}
                    aria-hidden
                  />
                  <span className="hidden sm:inline">
                    {syncing ? "Menyinkron..." : "Sinkron Sekarang"}
                  </span>
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setTab("notifications")}
                  aria-label={`Notifikasi (${unread} belum dibaca)`}
                  className="relative"
                >
                  <Bell className="h-5 w-5" aria-hidden />
                  {unread > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </Button>
              </div>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 pb-24 sm:px-6 sm:py-6 lg:pb-6">
            {tab === "dashboard" && (
              <DashboardView onOpenOrder={() => setTab("orders")} />
            )}
            {tab === "orders" && <OrdersView />}
            {tab === "stock" && <ProductsView />}
            {tab === "profit" && <ProfitView />}
            {tab === "notifications" && <NotificationsView />}
            {tab === "integration" && <SettingsView />}
          </main>

          <footer className="mt-auto hidden border-t bg-background px-6 py-4 text-center text-xs text-muted-foreground lg:block">
            OmzetKu — dashboard penjualan omnichannel untuk seller Shopee & TikTok Shop
            Indonesia
          </footer>
        </div>
      </div>

      {/* Navigasi bawah (mobile) */}
      <nav
        className="sticky bottom-0 z-20 border-t bg-background/95 backdrop-blur lg:hidden"
        aria-label="Navigasi bawah"
      >
        <div className="mx-auto grid max-w-lg grid-cols-6">
          {NAV.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              aria-current={tab === item.key ? "page" : undefined}
              aria-label={item.label}
              className={cn(
                "flex min-h-[44px] flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium",
                tab === item.key
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-muted-foreground"
              )}
            >
              <span className="relative">
                <item.icon className="h-5 w-5" aria-hidden />
                {item.key === "notifications" && unread > 0 && (
                  <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-emerald-600" />
                )}
              </span>
              {item.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

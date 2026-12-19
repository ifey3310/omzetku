"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  BellRing,
  CheckCheck,
  PackageCheck,
  RefreshCcw,
  Send,
  TriangleAlert,
  XCircle,
  Info,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingRows, PlatformBadge } from "@/components/shared";
import { formatTimeAgo } from "@/lib/format";
import type { NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  platform: string | null;
  orderId: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationsResponse {
  notifications: NotificationItem[];
  unread: number;
}

const TYPE_ICON: Record<string, typeof Bell> = {
  NEW_ORDER: PackageCheck,
  LOW_STOCK: TriangleAlert,
  SYNC_INFO: RefreshCcw,
  SYNC_ERROR: XCircle,
  SYSTEM: Info,
};

const TYPE_COLOR: Record<string, string> = {
  NEW_ORDER: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400",
  LOW_STOCK: "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400",
  SYNC_INFO: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950 dark:text-cyan-400",
  SYNC_ERROR: "bg-red-50 text-red-600 dark:bg-red-950 dark:text-red-400",
  SYSTEM: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function NotificationsView() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<NotificationsResponse>({
    queryKey: ["notifications"],
    queryFn: async () => {
      const res = await fetch("/api/notifications");
      if (!res.ok) throw new Error("Gagal memuat notifikasi");
      return res.json();
    },
    refetchInterval: 10000,
  });

  const markRead = useMutation({
    mutationFn: async (payload: { id?: string; all?: boolean }) => {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Gagal menandai notifikasi");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Bell className="h-4 w-4" aria-hidden />
          {data?.unread
            ? `${data.unread} notifikasi belum dibaca`
            : "Semua notifikasi sudah dibaca"}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => markRead.mutate({ all: true })}
          disabled={markRead.isPending || !data?.unread}
        >
          <CheckCheck className="h-4 w-4" aria-hidden />
          Tandai Semua Dibaca
        </Button>
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="max-h-[calc(100vh-16rem)] space-y-2 overflow-y-auto pr-1">
          {(data?.notifications ?? []).map((n) => {
            const Icon = TYPE_ICON[n.type] ?? Bell;
            return (
              <button
                key={n.id}
                onClick={() => !n.isRead && markRead.mutate({ id: n.id })}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors hover:bg-muted/50",
                  !n.isRead && "border-emerald-200 bg-emerald-50/40 dark:border-emerald-900 dark:bg-emerald-950/30"
                )}
              >
                <span className={cn("mt-0.5 rounded-xl p-2", TYPE_COLOR[n.type] ?? TYPE_COLOR.SYSTEM)}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{n.title}</span>
                    {n.platform && <PlatformBadge platform={n.platform} />}
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-emerald-500" aria-label="belum dibaca" />
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{n.message}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {formatTimeAgo(n.createdAt)}
                  </span>
                </span>
              </button>
            );
          })}
          {(data?.notifications ?? []).length === 0 && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-center">
              <BellRing className="h-8 w-8 text-muted-foreground" aria-hidden />
              <p className="font-medium">Belum ada notifikasi</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Notifikasi pesanan baru dan peringatan stok akan muncul di sini secara otomatis.
              </p>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-dashed p-4">
        <div className="flex items-start gap-3">
          <Send className="mt-0.5 h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden />
          <div className="text-sm">
            <p className="font-semibold">Mau notifikasi langsung ke Telegram?</p>
            <p className="mt-1 text-muted-foreground">
              Buka menu <strong>Integrasi</strong>, isi Bot Token dan Chat ID dari @BotFather,
              lalu kirim pesan uji. Setiap pesanan baru akan terkirim otomatis ke chat-mu.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

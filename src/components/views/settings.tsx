"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  Moon,
  PlugZap,
  RefreshCcw,
  Save,
  Send,
  ShieldCheck,
  Sun,
  Trash2,
  Unplug,
  Upload,
} from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SectionCard } from "@/components/shared";
import { formatDateTime } from "@/lib/format";
import type { FeeSettingDTO, IntegrationDTO } from "@/lib/types";

export function SettingsView() {
  const queryClient = useQueryClient();
  const { theme, setTheme } = useTheme();
  // Aman untuk SSR: di server bernilai "", di browser terisi asli
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const { data: integ } = useQuery<IntegrationDTO>({
    queryKey: ["integration"],
    queryFn: async () => {
      const res = await fetch("/api/integration");
      if (!res.ok) throw new Error("Gagal memuat integrasi");
      return res.json();
    },
  });

  const { data: fees } = useQuery<FeeSettingDTO>({
    queryKey: ["fees"],
    queryFn: async () => {
      const res = await fetch("/api/settings");
      if (!res.ok) throw new Error("Gagal memuat pengaturan fee");
      return res.json();
    },
  });

  const saveIntegration = useMutation({
    mutationFn: async (payload: Record<string, unknown>) => {
      const res = await fetch("/api/integration", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Gagal menyimpan");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Pengaturan tersimpan");
      queryClient.invalidateQueries({ queryKey: ["integration"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const saveFees = useMutation({
    mutationFn: async (payload: FeeSettingDTO) => {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error("Gagal menyimpan fee");
      return res.json();
    },
    onSuccess: () => {
      toast.success("Pengaturan fee tersimpan. Profit baru akan memakai nilai ini.");
      queryClient.invalidateQueries({ queryKey: ["fees"] });
      queryClient.invalidateQueries({ queryKey: ["profit"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Mode + tema */}
      <SectionCard
        title="Mode Aplikasi"
        description="Demo memakai data contoh. Live menarik pesanan asli dari marketplace terhubung."
        action={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ganti tema terang/gelap"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            <Sun className="hidden h-4 w-4 dark:block" aria-hidden />
            <Moon className="h-4 w-4 dark:hidden" aria-hidden />
          </Button>
        }
      >
        <div className="flex items-center justify-between rounded-xl border p-4">
          <div>
            <p className="font-semibold">
              {integ?.demoMode ? "Mode Demo aktif" : "Mode Live aktif"}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {integ?.demoMode
                ? "Pesanan contoh dibuat otomatis agar kamu bisa mencoba semua fitur."
                : "Data penjualan asli ditarik dari Shopee & TikTok Shop yang terhubung."}
            </p>
          </div>
          <Switch
            checked={!integ?.demoMode}
            disabled={!integ}
            onCheckedChange={(checked) =>
              saveIntegration.mutate({ demoMode: !checked })
            }
            aria-label="Ganti mode demo/live"
          />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Mode Live menyala otomatis begitu toko pertamamu selesai diotorisasi.
        </p>
      </SectionCard>

      {/* Shopee */}
      <ShopeeCard integ={integ} origin={origin} onSave={saveIntegration.mutate} />

      {/* TikTok */}
      <TikTokCard integ={integ} origin={origin} onSave={saveIntegration.mutate} />

      {/* Telegram */}
      <TelegramCard integ={integ} onSave={saveIntegration.mutate} />

      {/* Fee & sinkronisasi */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {fees && (
          <FeeCard
            key={`${fees.shopeeFeePct}-${fees.tiktokFeePct}-${fees.shippingCost}`}
            fees={fees}
            onSave={saveFees.mutate}
            pending={saveFees.isPending}
          />
        )}
        {integ && (
          <SyncCard
            key={integ.syncIntervalSec}
            integ={integ}
            origin={origin}
            onSave={saveIntegration.mutate}
          />
        )}
      </div>

      {/* Backup & restore */}
      <BackupCard />
    </div>
  );
}

function StatusChip({ status }: { status: string }) {
  const connected = status === "connected";
  return (
    <Badge
      className={
        connected
          ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
          : "bg-slate-100 text-slate-600 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300"
      }
    >
      {connected ? (
        <>
          <BadgeCheck className="mr-1 h-3 w-3" aria-hidden />
          Terhubung
        </>
      ) : (
        <>
          <Unplug className="mr-1 h-3 w-3" aria-hidden />
          Belum Terhubung
        </>
      )}
    </Badge>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  const copy = () => {
    navigator.clipboard.writeText(value).then(
      () => toast.success(`${label} disalin`),
      () => toast.error("Gagal menyalin")
    );
  };
  return (
    <div className="flex items-center gap-2">
      <code
        className="min-w-0 flex-1 truncate rounded-lg bg-muted px-3 py-2 text-xs"
        suppressHydrationWarning
      >
        {value}
      </code>
      <Button variant="outline" size="icon" onClick={copy} aria-label={`Salin ${label}`}>
        <Copy className="h-4 w-4" aria-hidden />
      </Button>
    </div>
  );
}

function ShopeeCard({
  integ,
  origin,
  onSave,
}: {
  integ?: IntegrationDTO;
  origin: string;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState({ partnerId: "", partnerKey: "", shopId: "", env: "sandbox" });
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const buildUrl = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/integration/shopee/auth-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          partnerId: form.partnerId || undefined,
          partnerKey: form.partnerKey || undefined,
          shopId: form.shopId || undefined,
          env: form.env,
        }),
      });
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok || !json?.url) throw new Error(json?.error ?? "Gagal membuat tautan");
      return json.url;
    },
    onSuccess: (url) => {
      setAuthUrl(url);
      toast.success("Tautan otorisasi dibuat — buka dan login akun Shopee-mu");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <SectionCard
      title="Toko Shopee"
      description="Hubungkan via Shopee Open Platform (open.shopee.com)"
      action={<StatusChip status={integ?.shopee.status ?? "disconnected"} />}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="sp-pid">Partner ID</Label>
          <Input
            id="sp-pid"
            placeholder="misal: 1012345"
            value={form.partnerId}
            onChange={(e) => setForm({ ...form, partnerId: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-key">Partner Key</Label>
          <Input
            id="sp-key"
            type="password"
            placeholder="dari Console Shopee"
            value={form.partnerKey}
            onChange={(e) => setForm({ ...form, partnerKey: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="sp-shop">Shop ID (opsional)</Label>
          <Input
            id="sp-shop"
            placeholder="otomatis setelah otorisasi"
            value={integ?.shopee.shopId ?? form.shopId}
            onChange={(e) => setForm({ ...form, shopId: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Lingkungan</Label>
          <Select value={form.env} onValueChange={(v) => setForm({ ...form, env: v })}>
            <SelectTrigger aria-label="Lingkungan Shopee">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="sandbox">Sandbox (uji coba)</SelectItem>
              <SelectItem value="live">Live (produksi)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-xs text-muted-foreground">
          URL Callback (daftarkan di Console Shopee):
        </p>
        <CopyField label="Callback Shopee" value={`${origin}/api/integration/shopee/callback`} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => buildUrl.mutate()} disabled={buildUrl.isPending || busy}>
          <Link2 className="h-4 w-4" aria-hidden />
          Buat Tautan Otorisasi
        </Button>
        {authUrl && (
          <Button size="sm" variant="outline" asChild>
            <a href={authUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden />
              Buka & Login Shopee
            </a>
          </Button>
        )}
        {integ?.shopee.status === "connected" && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => onSave({ shopee: { disconnect: true } })}
          >
            <Unplug className="h-4 w-4" aria-hidden />
            Putuskan
          </Button>
        )}
      </div>

      {integ?.shopee.connectedAt && (
        <p className="mt-2 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          Terhubung sejak {formatDateTime(integ.shopee.connectedAt)}
        </p>
      )}

      <Accordion type="single" collapsible className="mt-3">
        <AccordionItem value="guide">
          <AccordionTrigger className="text-sm font-medium">
            Cara mendapatkan Partner ID & Key (panduan langkah demi langkah)
          </AccordionTrigger>
          <AccordionContent className="space-y-2 text-sm text-muted-foreground">
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Buka{" "}
                <a
                  className="font-medium text-emerald-600 underline dark:text-emerald-400"
                  href="https://open.shopee.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  open.shopee.com
                </a>{" "}
                dan login dengan akun seller Shopee-mu.
              </li>
              <li>
                Syarat pasar Indonesia: Mall Seller, Managed Seller, atau seller dengan
                minimal 30 pesanan dalam 30 hari terakhir. Pastikan tokomu memenuhi salah satu.
              </li>
              <li>
                Masuk ke Console &gt; App Management, buat app baru, lalu salin Partner ID
                dan Partner Key ke form di atas.
              </li>
              <li>Daftarkan URL callback di atas pada pengaturan app-mu.</li>
              <li>
                Klik "Buat Tautan Otorisasi", buka tautannya, login Shopee, dan setujui
                akses. Selesai — pesanan mulai masuk otomatis.
              </li>
            </ol>
            <p className="rounded-lg bg-muted p-2 text-xs">
              Catatan: pemrosesan persetujuan app oleh Shopee bisa memakan waktu beberapa hari.
              Sembari menunggu, kamu bisa memakai Mode Sandbox untuk uji coba.
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </SectionCard>
  );
}

function TikTokCard({
  integ,
  origin,
  onSave,
}: {
  integ?: IntegrationDTO;
  origin: string;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState({ appKey: "", appSecret: "", serviceId: "" });
  const [authUrl, setAuthUrl] = useState<string | null>(null);

  const buildUrl = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/integration/tiktok/auth-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appKey: form.appKey || undefined,
          appSecret: form.appSecret || undefined,
          serviceId: form.serviceId || undefined,
        }),
      });
      const json = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (!res.ok || !json?.url) throw new Error(json?.error ?? "Gagal membuat tautan");
      return json.url;
    },
    onSuccess: (url) => {
      setAuthUrl(url);
      toast.success("Tautan otorisasi dibuat — buka dan login TikTok-mu");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  return (
    <SectionCard
      title="Toko TikTok Shop"
      description="Via TikTok Shop Partner Center (partner.tiktokshop.com)"
      action={<StatusChip status={integ?.tiktok.status ?? "disconnected"} />}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tt-key">App Key</Label>
          <Input
            id="tt-key"
            placeholder="dari Partner Center"
            value={form.appKey}
            onChange={(e) => setForm({ ...form, appKey: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tt-secret">App Secret</Label>
          <Input
            id="tt-secret"
            type="password"
            placeholder="dari Partner Center"
            value={form.appSecret}
            onChange={(e) => setForm({ ...form, appSecret: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="tt-service">Service ID (angka panjang di halaman app-mu)</Label>
          <Input
            id="tt-service"
            inputMode="numeric"
            placeholder="cth: 7719722433871267602"
            value={form.serviceId}
            onChange={(e) => setForm({ ...form, serviceId: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            Ada di halaman app kamu di Partner Center — angka panjang di samping
            nama app (ID). Salin bulat-bulat, jangan diketik ulang.
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        <p className="text-xs text-muted-foreground">URL Callback (daftarkan di Partner Center):</p>
        <CopyField label="Callback TikTok" value={`${origin}/api/integration/tiktok/callback`} />
        <p className="text-xs text-muted-foreground">URL Webhook (opsional, push realtime):</p>
        <CopyField label="Webhook TikTok" value={`${origin}/api/webhooks/tiktok`} />
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={() => buildUrl.mutate()} disabled={buildUrl.isPending}>
          <Link2 className="h-4 w-4" aria-hidden />
          Buat Tautan Otorisasi
        </Button>
        {authUrl && (
          <Button size="sm" variant="outline" asChild>
            <a href={authUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden />
              Buka & Login TikTok
            </a>
          </Button>
        )}
        {integ?.tiktok.status === "connected" && (
          <Button
            size="sm"
            variant="destructive"
            onClick={() => onSave({ tiktok: { disconnect: true } })}
          >
            <Unplug className="h-4 w-4" aria-hidden />
            Putuskan
          </Button>
        )}
      </div>

      {integ?.tiktok.connectedAt && (
        <p className="mt-2 flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          Terhubung sejak {formatDateTime(integ.tiktok.connectedAt)}
        </p>
      )}

      <Accordion type="single" collapsible className="mt-3">
        <AccordionItem value="guide">
          <AccordionTrigger className="text-sm font-medium">
            Cara mendapatkan App Key & Secret (panduan langkah demi langkah)
          </AccordionTrigger>
          <AccordionContent className="space-y-2 text-sm text-muted-foreground">
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Buka{" "}
                <a
                  className="font-medium text-emerald-600 underline dark:text-emerald-400"
                  href="https://partner.tiktokshop.com"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  partner.tiktokshop.com
                </a>{" "}
                dan login dengan akun seller TikTok Shop-mu.
              </li>
              <li>
                Khusus Indonesia: TikTok Shop kini menyatu dengan Tokopedia
                ("Tokopedia & TikTok Shop"). Gunakan akun Seller Center yang sama.
              </li>
              <li>
                Buka app kamu di Partner Center. Salin (pakai tombol salin, jangan
                ketik ulang) tiga hal: <b>App Key</b>, <b>App Secret</b>, dan <b>Service
                ID</b> (angka panjang di samping nama app).
              </li>
              <li>Daftarkan URL callback dan webhook di atas pada pengaturan app.</li>
              <li>
                Isi ketiga kolom di atas, klik "Buat Tautan Otorisasi", login
                dengan <b>akun utama</b> Seller Center-mu, setujui akses — pesanan
                mulai tersinkron otomatis.
              </li>
            </ol>
            <p className="rounded-lg bg-muted p-2 text-xs">
              Catatan: review app TikTok Shop umumnya butuh dokumen identitas/usaha
              dan beberapa hari kerja.
            </p>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </SectionCard>
  );
}

function TelegramCard({
  integ,
  onSave,
}: {
  integ?: IntegrationDTO;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState({ botToken: "", chatId: "" });
  const [testing, setTesting] = useState(false);

  const test = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: form.botToken || undefined, chatId: form.chatId || undefined }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (json?.ok) {
        toast.success("Tes terkirim! Cek chat Telegram-mu");
        window.location.reload();
      } else {
        toast.error(json?.error ?? "Gagal mengirim tes");
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <SectionCard
      title="Notifikasi Telegram"
      description="Kirim pesan uji untuk mengaktifkan alert pesanan baru"
      action={
        <Badge
          variant={integ?.telegram.enabled ? "default" : "secondary"}
          className={
            integ?.telegram.enabled
              ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300"
              : ""
          }
        >
          {integ?.telegram.enabled ? "Aktif" : "Nonaktif"}
        </Badge>
      }
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="tg-token">Bot Token (dari @BotFather)</Label>
          <Input
            id="tg-token"
            type="password"
            placeholder="123456:ABC-DEF..."
            value={form.botToken}
            onChange={(e) => setForm({ ...form, botToken: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="tg-chat">Chat ID (dari @userinfobot)</Label>
          <Input
            id="tg-chat"
            placeholder="misal: 812345678"
            value={form.chatId}
            onChange={(e) => setForm({ ...form, chatId: e.target.value })}
          />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm" onClick={test} disabled={testing}>
          <Send className="h-4 w-4" aria-hidden />
          {testing ? "Mengirim..." : "Kirim Pesan Uji"}
        </Button>
        {integ?.telegram.enabled && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onSave({ telegram: { enabled: false } })}
          >
            Matikan
          </Button>
        )}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Cara cepat: chat <strong>@BotFather</strong> di Telegram untuk membuat bot, lalu chat
        bot-mu sekali dan ambil Chat ID dari <strong>@userinfobot</strong>.
      </p>
    </SectionCard>
  );
}

function FeeCard({
  fees,
  onSave,
  pending,
}: {
  fees: FeeSettingDTO;
  onSave: (payload: FeeSettingDTO) => void;
  pending: boolean;
}) {
  // State di-reset lewat key komponen saat nilai tersimpan berubah
  const [form, setForm] = useState<FeeSettingDTO>(fees);

  return (
    <SectionCard
      title="Fee Marketplace & Ongkir"
      description="Dipakai untuk kalkulasi profit pesanan baru"
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="fee-shopee">Fee Shopee (%)</Label>
          <Input
            id="fee-shopee"
            type="number"
            step="0.1"
            min={0}
            max={100}
            value={form.shopeeFeePct}
            onChange={(e) => setForm({ ...form, shopeeFeePct: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fee-tiktok">Fee TikTok Shop (%)</Label>
          <Input
            id="fee-tiktok"
            type="number"
            step="0.1"
            min={0}
            max={100}
            value={form.tiktokFeePct}
            onChange={(e) => setForm({ ...form, tiktokFeePct: Number(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="fee-ongkir">Ongkir rata-rata ditanggung penjual (Rp)</Label>
          <Input
            id="fee-ongkir"
            type="number"
            min={0}
            step={500}
            value={form.shippingCost}
            onChange={(e) => setForm({ ...form, shippingCost: Number(e.target.value) })}
          />
        </div>
        <Button size="sm" onClick={() => onSave(form)} disabled={pending}>
          <Save className="h-4 w-4" aria-hidden />
          Simpan Fee
        </Button>
        <p className="text-xs text-muted-foreground">
          Nilai default adalah estimasi umum. Cek fee asli tokomu di Seller Centre masing-masing
          (biaya admin/komisi berbeda per jenis seller & program) lalu sesuaikan di sini.
        </p>
      </div>
    </SectionCard>
  );
}

function SyncCard({
  integ,
  origin,
  onSave,
}: {
  integ: IntegrationDTO;
  origin: string;
  onSave: (payload: Record<string, unknown>) => void;
}) {
  // State di-reset lewat key komponen saat interval tersimpan berubah
  const [interval, setIntervalValue] = useState(integ.syncIntervalSec);

  return (
    <SectionCard
      title="Sinkronisasi Otomatis"
      description="Seberapa sering aplikasi menarik data terbaru"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between rounded-xl border p-3">
          <div className="flex items-center gap-2">
            <RefreshCcw className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <div>
              <p className="text-sm font-semibold">Sinkron otomatis</p>
              <p className="text-xs text-muted-foreground">
                Terakhir: {integ?.lastSyncAt ? formatDateTime(integ.lastSyncAt) : "belum pernah"}
              </p>
            </div>
          </div>
          <Switch
            checked={integ?.autoSync ?? true}
            onCheckedChange={(checked) => onSave({ autoSync: checked })}
            aria-label="Aktifkan sinkronisasi otomatis"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="sync-interval">Interval (detik)</Label>
          <div className="flex gap-2">
            <Input
              id="sync-interval"
              type="number"
              min={10}
              max={3600}
              value={interval}
              onChange={(e) => setIntervalValue(Number(e.target.value))}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={() => onSave({ syncIntervalSec: interval })}
            >
              <Save className="h-4 w-4" aria-hidden />
              Simpan
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Endpoint webhook Shopee (opsional, push realtime — perlu domain publik):
          </p>
          <CopyField label="Webhook Shopee" value={`${origin}/api/webhooks/shopee`} />
        </div>

        <p className="rounded-lg bg-muted p-2 text-xs text-muted-foreground">
          Mode polling aman untuk memulai. Webhook realtime bisa diaktifkan setelah aplikasi
          ini di-hosting dengan domain publik (mis. VPS atau layanan cloud).
        </p>
      </div>
    </SectionCard>
  );
}

function BackupCard() {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"json" | "db" | "restore" | "reset" | null>(null);
  const [armed, setArmed] = useState(false);

  /** Unduh file lewat fetch agar error (mode cloud) bisa ditangani dengan toast. */
  async function download(url: string, kind: "json" | "db") {
    setBusy(kind);
    try {
      const res = await fetch(url);
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || contentType.includes("application/json")) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? "Gagal membuat file backup");
      }
      const blob = await res.blob();
      const name =
        res.headers
          .get("content-disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? "omzetku-backup.json";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success("File backup berhasil diunduh. Simpan di tempat aman!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengunduh backup");
    } finally {
      setBusy(null);
    }
  }

  async function handleRestore(file: File) {
    setBusy("restore");
    try {
      const text = await file.text();
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        throw new Error(body?.message ?? "Restore gagal");
      }
      toast.success(body.message ?? "Restore berhasil");
      // Muat ulang semua data di seluruh aplikasi
      await queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restore gagal");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  /** Hapus semua data (tombol Mulai dari Awal) — konfirmasi dua ketukan. */
  async function handleReset() {
    setBusy("reset");
    try {
      const res = await fetch("/api/backup", { method: "DELETE" });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        throw new Error(body?.message ?? "Gagal menghapus data");
      }
      toast.success(body.message ?? "Semua data berhasil dihapus");
      // Muat ulang semua data di seluruh aplikasi
      await queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menghapus data");
    } finally {
      setBusy(null);
      setArmed(false);
    }
  }

  return (
    <SectionCard
      title="Backup & Restore"
      description="Amankan data penjualan — unduh rutin atau pindahkan ke komputer lain"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <p className="text-sm font-semibold">Backup Data (JSON)</p>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Produk, pesanan, dan notifikasi dalam satu file kecil. Bisa
            dipakai di komputer lain maupun mode cloud.
          </p>
          <Button
            className="mt-3 w-full"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() => download("/api/backup", "json")}
          >
            <Download className="h-4 w-4" aria-hidden />
            {busy === "json" ? "Menyiapkan..." : "Unduh Backup JSON"}
          </Button>
        </div>

        <div className="rounded-xl border p-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
            <p className="text-sm font-semibold">Snapshot Database (.db)</p>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Salinan utuh database lokal (termasuk pengaturan). Hanya tersedia
            saat aplikasi berjalan lokal.
          </p>
          <Button
            className="mt-3 w-full"
            variant="outline"
            size="sm"
            disabled={busy !== null}
            onClick={() => download("/api/backup/file", "db")}
          >
            <Download className="h-4 w-4" aria-hidden />
            {busy === "db" ? "Menyiapkan..." : "Unduh File .db"}
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-dashed p-4">
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />
          <p className="text-sm font-semibold">Restore dari Backup JSON</p>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Mengembalikan data dari file backup.{" "}
          <span className="font-semibold text-amber-600 dark:text-amber-400">
            Data produk & pesanan saat ini akan diganti seluruhnya.
          </span>{" "}
          Kredensial toko & pengaturan tidak terpengaruh.
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleRestore(file);
          }}
        />
        <Button
          className="mt-3"
          size="sm"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="h-4 w-4" aria-hidden />
          {busy === "restore" ? "Memulihkan..." : "Pilih File Backup"}
        </Button>
      </div>

      <div className="rounded-xl border border-destructive/40 p-4">
        <div className="flex items-center gap-2">
          <Trash2 className="h-4 w-4 text-destructive" aria-hidden />
          <p className="text-sm font-semibold">Mulai dari Awal (Hapus Semua Data)</p>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Menghapus seluruh produk, pesanan, dan notifikasi — ideal untuk
          membersihkan data demo sebelum mengisi data toko aslimu. Pengaturan,
          fee, dan kredensial toko tetap aman.
        </p>
        {armed ? (
          <Button
            className="mt-3"
            size="sm"
            variant="destructive"
            disabled={busy !== null}
            onClick={handleReset}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            {busy === "reset" ? "Menghapus..." : "Yakin — Hapus Semua Sekarang"}
          </Button>
        ) : (
          <Button
            className="mt-3"
            size="sm"
            variant="outline"
            disabled={busy !== null}
            onClick={() => {
              setArmed(true);
              window.setTimeout(() => setArmed(false), 6000);
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Mulai dari Awal
          </Button>
        )}
        {armed && (
          <p className="mt-1 text-xs font-medium text-destructive">
            Tekan tombol merah sekali lagi dalam 6 detik untuk konfirmasi.
          </p>
        )}
      </div>
    </SectionCard>
  );
}

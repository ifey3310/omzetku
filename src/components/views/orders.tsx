"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, PackageSearch, RotateCcw, Search, Truck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, LoadingRows, PlatformBadge, StatusBadge } from "@/components/shared";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { formatDateTime, formatIDR } from "@/lib/format";
import { ORDER_STATUS_LABEL, type OrderDTO, type OrderStatus } from "@/lib/types";

interface OrdersResponse {
  orders: OrderDTO[];
  total: number;
  page: number;
  totalPages: number;
}

const STATUS_OPTIONS: (OrderStatus | "ALL")[] = [
  "ALL",
  "UNPAID",
  "READY_TO_SHIP",
  "SHIPPED",
  "COMPLETED",
  "CANCELLED",
];

export function OrdersView() {
  const [platform, setPlatform] = useState<string>("ALL");
  const [status, setStatus] = useState<string>("ALL");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<OrderDTO | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const queryClient = useQueryClient();

  const params = useMemo(() => {
    const sp = new URLSearchParams();
    if (platform !== "ALL") sp.set("platform", platform);
    if (status !== "ALL") sp.set("status", status);
    if (search) sp.set("q", search);
    sp.set("page", String(page));
    return sp.toString();
  }, [platform, status, search, page]);

  const { data, isLoading } = useQuery<OrdersResponse>({
    queryKey: ["orders", params],
    queryFn: async () => {
      const res = await fetch(`/api/orders?${params}`);
      if (!res.ok) throw new Error("Gagal memuat pesanan");
      return res.json();
    },
    refetchInterval: 15000,
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OrderStatus }) => {
      const res = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? "Gagal mengubah status");
      }
      return res.json();
    },
    onSuccess: (updated: OrderDTO) => {
      toast.success(`Pesanan ${updated.orderRef} → ${ORDER_STATUS_LABEL[updated.status]}`);
      setSelected(updated);
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const exportUrl = useMemo(() => {
    const sp = new URLSearchParams();
    if (platform !== "ALL") sp.set("platform", platform);
    return `/api/export/orders?${sp.toString()}`;
  }, [platform]);

  return (
    <div className="space-y-4">
      {/* Filter */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            placeholder="Cari no. order, pembeli, atau kota..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setSearch(q);
                setPage(1);
              }
            }}
            className="pl-9"
            aria-label="Cari pesanan"
          />
        </div>
        <div className="flex gap-2">
          <Select
            value={platform}
            onValueChange={(v) => {
              setPlatform(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-40" aria-label="Filter platform">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">Semua Platform</SelectItem>
              <SelectItem value="SHOPEE">Shopee</SelectItem>
              <SelectItem value="TIKTOK">TikTok Shop</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={status}
            onValueChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger className="w-full sm:w-44" aria-label="Filter status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === "ALL" ? "Semua Status" : ORDER_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            asChild
            className="shrink-0"
          >
            <a href={exportUrl} download>
              <Download className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Ekspor CSV</span>
            </a>
          </Button>
          <Button
            variant="outline"
            className="shrink-0"
            onClick={() => setImportOpen(true)}
          >
            <Upload className="h-4 w-4" aria-hidden />
            <span className="hidden sm:inline">Impor File</span>
          </Button>
        </div>
      </div>

      <ImportOrdersDialog open={importOpen} onOpenChange={setImportOpen} />

      {/* Tabel */}
      {isLoading ? (
        <LoadingRows rows={8} />
      ) : !data || data.orders.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="Tidak ada pesanan"
          description="Coba ubah filter atau kata kunci pencarian. Pesanan baru muncul otomatis setelah sinkronisasi."
        />
      ) : (
        <>
          <div className="rounded-xl border overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-32">No. Order</TableHead>
                  <TableHead className="min-w-24">Platform</TableHead>
                  <TableHead className="min-w-44">Produk</TableHead>
                  <TableHead className="min-w-28">Pembeli</TableHead>
                  <TableHead className="text-right">Omzet</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                  <TableHead className="min-w-28">Status</TableHead>
                  <TableHead className="min-w-32">Tanggal</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.orders.map((o) => (
                  <TableRow
                    key={o.id}
                    className="cursor-pointer"
                    onClick={() => setSelected(o)}
                  >
                    <TableCell className="font-mono text-xs">{o.orderRef}</TableCell>
                    <TableCell>
                      <PlatformBadge platform={o.platform} />
                    </TableCell>
                    <TableCell className="max-w-56">
                      <span className="block truncate text-sm">
                        {o.items.map((it) => `${it.name}${it.qty > 1 ? ` x${it.qty}` : ""}`).join(", ")}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="block text-sm">{o.customerName}</span>
                      <span className="block text-xs text-muted-foreground">{o.city}</span>
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatIDR(o.subtotal)}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${
                        o.profit >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {formatIDR(o.profit)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(o.orderDate)}
                    </TableCell>
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(o);
                        }}
                        aria-label={`Lihat detail ${o.orderRef}`}
                      >
                        <Eye className="h-4 w-4" aria-hidden />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          <div className="flex flex-col items-center justify-between gap-2 sm:flex-row">
            <p className="text-xs text-muted-foreground">
              {data.total} pesanan ditemukan · halaman {data.page} dari {data.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Dialog detail */}
      <Dialog open={!!selected} onOpenChange={(open) => !open && setSelected(null)}>
        <DialogContent className="max-w-lg">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm">{selected.orderRef}</span>
                  <PlatformBadge platform={selected.platform} />
                  <StatusBadge status={selected.status} />
                </DialogTitle>
                <DialogDescription>
                  {formatDateTime(selected.orderDate)} · {selected.customerName} ({selected.city})
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div>
                  <h4 className="mb-2 text-sm font-semibold">Produk</h4>
                  <div className="space-y-1.5">
                    {selected.items.map((it) => (
                      <div key={it.id} className="flex justify-between gap-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">
                          {it.name} {it.qty > 1 && <span className="text-muted-foreground">x{it.qty}</span>}
                        </span>
                        <span className="tabular-nums">{formatIDR(it.unitPrice * it.qty)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-muted/50 p-3 text-sm">
                  <div className="flex justify-between py-0.5">
                    <span className="text-muted-foreground">Omzet barang</span>
                    <span className="font-semibold tabular-nums">{formatIDR(selected.subtotal)}</span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-muted-foreground">Fee marketplace</span>
                    <span className="tabular-nums text-red-600 dark:text-red-400">
                      -{formatIDR(selected.adminFee)}
                    </span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-muted-foreground">Ongkir ditanggung penjual</span>
                    <span className="tabular-nums text-red-600 dark:text-red-400">
                      -{formatIDR(selected.shippingCost)}
                    </span>
                  </div>
                  <div className="flex justify-between py-0.5">
                    <span className="text-muted-foreground">Modal produk</span>
                    <span className="tabular-nums text-red-600 dark:text-red-400">
                      -{formatIDR(selected.cogs)}
                    </span>
                  </div>
                  <div className="mt-2 flex justify-between border-t pt-2 font-bold">
                    <span>Profit bersih</span>
                    <span
                      className={
                        selected.profit >= 0
                          ? "tabular-nums text-emerald-600 dark:text-emerald-400"
                          : "tabular-nums text-red-600 dark:text-red-400"
                      }
                    >
                      {formatIDR(selected.profit)}
                    </span>
                  </div>
                </div>

                {selected.status !== "CANCELLED" && (
                  <div className="flex flex-wrap gap-2">
                    {selected.status === "READY_TO_SHIP" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          updateStatus.mutate({ id: selected.id, status: "SHIPPED" })
                        }
                        disabled={updateStatus.isPending}
                      >
                        <Truck className="h-4 w-4" aria-hidden />
                        Tandai Dikirim
                      </Button>
                    )}
                    {(selected.status === "SHIPPED" || selected.status === "READY_TO_SHIP") && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          updateStatus.mutate({ id: selected.id, status: "COMPLETED" })
                        }
                        disabled={updateStatus.isPending}
                      >
                        Tandai Selesai
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() =>
                        updateStatus.mutate({ id: selected.id, status: "CANCELLED" })
                      }
                      disabled={updateStatus.isPending}
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden />
                      Batalkan
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Impor pesanan dari file ekspor Seller Center (TikTok / Shopee) — tanpa API
// ---------------------------------------------------------------------------

interface ImportPreviewData {
  ok: true;
  filename: string;
  totalRows: number;
  totalOrders: number;
  detected: Record<string, number | undefined>;
  headers: { label: string; letter: string }[];
  previewOrders: Array<{
    orderId: string;
    date: string;
    status: OrderStatus;
    customer: string;
    itemCount: number;
    subtotal: number;
    items: Array<{ name: string; qty: number; unitPrice: number }>;
  }>;
  warnings: string[];
}

interface ImportResult {
  ok: boolean;
  message: string;
  created?: number;
  skippedDuplicate?: number;
  importedItems?: number;
  unmatchedItems?: number;
  revenueTotal?: number;
}

const IMPORT_ROLES: Array<{ role: string; label: string }> = [
  { role: "orderId", label: "No. Pesanan" },
  { role: "date", label: "Tanggal" },
  { role: "product", label: "Nama Produk" },
  { role: "sku", label: "SKU" },
  { role: "qty", label: "Jumlah" },
  { role: "unitPrice", label: "Harga Satuan" },
  { role: "rowTotal", label: "Total Bayar" },
  { role: "status", label: "Status" },
  { role: "customer", label: "Nama Pembeli" },
  { role: "city", label: "Kota" },
];

function ImportOrdersDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<"pick" | "previewing" | "preview" | "committing" | "done">("pick");
  const [platform, setPlatform] = useState<"TIKTOK" | "SHOPEE">("TIKTOK");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewData | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | undefined>>({});
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setPhase("pick");
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
    if (fileRef.current) fileRef.current.value = "";
  }

  async function startPreview(f: File) {
    setFile(f);
    setPhase("previewing");
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", f);
      fd.set("platform", platform);
      const res = await fetch("/api/import/orders?mode=preview", { method: "POST", body: fd });
      const body = (await res.json().catch(() => null)) as ImportPreviewData | { ok: false; message?: string } | null;
      if (!res.ok || !body || !("ok" in body) || body.ok !== true) {
        throw new Error((body as { message?: string })?.message ?? "Gagal membaca file");
      }
      setPreview(body);
      setMapping(body.detected ?? {});
      setPhase("preview");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membaca file");
      setPhase("pick");
    }
  }

  async function commitImport() {
    if (!file) return;
    setPhase("committing");
    setError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("platform", platform);
      fd.set("mapping", JSON.stringify(mapping));
      const res = await fetch("/api/import/orders?mode=commit", { method: "POST", body: fd });
      const body = (await res.json().catch(() => null)) as ImportResult | null;
      if (!res.ok || !body?.ok) {
        throw new Error(body?.message ?? "Impor gagal");
      }
      setResult(body);
      toast.success(body.message ?? "Impor berhasil");
      await queryClient.invalidateQueries();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Impor gagal");
      setPhase("preview");
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" aria-hidden />
            Impor Pesanan dari Seller Center
          </DialogTitle>
          <DialogDescription>
            Ekspor file pesanan dari TikTok / Shopee Seller Center, lalu unggah di sini.
            Duplikat otomatis dilewati — pesanan tanpa API, tanpa developer.
          </DialogDescription>
        </DialogHeader>

        {/* PILIH FILE */}
        {(phase === "pick" || phase === "previewing") && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <p className="text-sm font-medium">File ini dari marketplace mana?</p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={platform === "TIKTOK" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPlatform("TIKTOK")}
                >
                  TikTok Shop
                </Button>
                <Button
                  variant={platform === "SHOPEE" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setPlatform("SHOPEE")}
                >
                  Shopee
                </Button>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,.txt"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) startPreview(f);
              }}
            />
            <Button className="w-full" disabled={phase === "previewing"} onClick={() => fileRef.current?.click()}>
              <Upload className="h-4 w-4" aria-hidden />
              {phase === "previewing" ? "Membaca file..." : "Pilih File Excel / CSV"}
            </Button>

            {error && (
              <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
            )}

            <div className="rounded-lg bg-muted p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-semibold text-foreground">Cara ekspor dari Seller Center:</p>
              <ol className="list-inside list-decimal space-y-1">
                <li>Buka Seller Center lewat browser HP (aktifkan &quot;Situs desktop&quot;)</li>
                <li>Menu <b>Pesanan / Orders</b> → pilih rentang tanggal</li>
                <li>Klik <b>Export / Ekspor</b> → unduh file (xlsx/csv)</li>
                <li>File tersimpan otomatis di folder Download HP</li>
              </ol>
            </div>
          </div>
        )}

        {/* PRATINJAU */}
        {phase === "preview" && preview && (
          <div className="space-y-4">
            <div className="rounded-lg border p-3 text-sm">
              <p className="font-semibold">{preview.filename}</p>
              <p className="text-muted-foreground">
                {preview.totalRows} baris → ±{preview.totalOrders} pesanan akan dibuat
                {platform === "SHOPEE" ? " (Shopee)" : " (TikTok Shop)"}
              </p>
            </div>

            {preview.warnings.length > 0 && (
              <ul className="space-y-1 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                {preview.warnings.map((w, i) => (
                  <li key={i}>• {w}</li>
                ))}
              </ul>
            )}

            <Accordion type="single" collapsible>
              <AccordionItem value="mapping">
                <AccordionTrigger className="text-sm">Sesuaikan Kolom (opsional)</AccordionTrigger>
                <AccordionContent className="space-y-2">
                  {IMPORT_ROLES.map(({ role, label }) => (
                    <div key={role} className="flex items-center justify-between gap-2">
                      <p className="text-xs text-muted-foreground">{label}</p>
                      <Select
                        value={mapping[role] !== undefined ? String(mapping[role]) : "none"}
                        onValueChange={(v) =>
                          setMapping((m) => ({ ...m, [role]: v === "none" ? undefined : Number(v) }))
                        }
                      >
                        <SelectTrigger className="h-8 w-48 text-xs" aria-label={`Kolom untuk ${label}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">— tidak dipakai —</SelectItem>
                          {preview.headers.map((h, i) => (
                            <SelectItem key={i} value={String(i)}>
                              {h.letter}: {h.label.length > 22 ? `${h.label.slice(0, 22)}…` : h.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <div className="rounded-lg border">
              <p className="border-b p-2 text-xs font-semibold text-muted-foreground">
                Pratinjau (maks. 6 pesanan pertama)
              </p>
              <div className="divide-y">
                {preview.previewOrders.map((o) => (
                  <div key={o.orderId} className="p-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-medium">{o.orderId}</p>
                      <span className="shrink-0 text-muted-foreground">{formatIDR(o.subtotal)}</span>
                    </div>
                    <p className="text-muted-foreground">
                      {formatDateTime(o.date)} · {ORDER_STATUS_LABEL[o.status]} · {o.customer}
                    </p>
                    {o.items.map((it, i) => (
                      <p key={i} className="truncate text-muted-foreground">
                        — {it.name} ×{it.qty} @ {formatIDR(it.unitPrice)}
                      </p>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {error && (
              <p className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={reset}>
                Ganti File
              </Button>
              <Button className="flex-1" onClick={commitImport}>
                Impor Sekarang
              </Button>
            </div>
          </div>
        )}

        {/* SEDANG IMPOR */}
        {phase === "committing" && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Sedang mengimpor pesanan...
          </p>
        )}

        {/* SELESAI */}
        {phase === "done" && result && (
          <div className="space-y-4">
            <p className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-400">
              {result.message}
            </p>
            <div className="grid grid-cols-2 gap-2 text-center text-xs">
              <div className="rounded-lg border p-3">
                <p className="text-lg font-bold">{result.created ?? 0}</p>
                <p className="text-muted-foreground">Pesanan baru</p>
              </div>
              <div className="rounded-lg border p-3">
                <p className="text-lg font-bold">{formatIDR(result.revenueTotal ?? 0)}</p>
                <p className="text-muted-foreground">Nilai omzet</p>
              </div>
            </div>
            {(result.unmatchedItems ?? 0) > 0 && (
              <p className="rounded-lg bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-400">
                {result.unmatchedItems} item tidak cocok dengan produk di menu Stok — pesanannya
                tetap masuk, tetapi profitnya dihitung tanpa modal (HPP 0). Tambahkan produk /
                samakan SKU di menu Stok agar laporan profit akurat untuk impor berikutnya.
              </p>
            )}
            <Button className="w-full" onClick={() => onOpenChange(false)}>
              Selesai
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

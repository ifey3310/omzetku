"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Boxes, PackagePlus, PackageX, Plus, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadingRows } from "@/components/shared";
import { formatIDR, formatNumber } from "@/lib/format";
import type { ProductDTO } from "@/lib/types";

function StockStatus({ p }: { p: ProductDTO }) {
  if (p.stock <= 0) {
    return <Badge variant="destructive">Habis</Badge>;
  }
  if (p.stock <= p.lowStockThreshold) {
    return (
      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 dark:bg-amber-950 dark:text-amber-300">
        <AlertTriangle className="mr-1 h-3 w-3" aria-hidden />
        Menipis ({p.stock})
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300">
      Aman ({p.stock})
    </Badge>
  );
}

export function ProductsView() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<ProductDTO | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ stock: "", priceShopee: "", priceTiktok: "", cogs: "" });

  const { data: products, isLoading } = useQuery<ProductDTO[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Gagal memuat produk");
      return res.json();
    },
    refetchInterval: 20000,
  });

  const saveProduct = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Record<string, number> }) => {
      const res = await fetch(`/api/products/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? "Gagal menyimpan produk");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Produk tersimpan. Stok akan terdorong ke marketplace saat terhubung.");
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const createProduct = useMutation({
    mutationFn: async (data: Omit<ProductDTO, "id" | "isActive" | "sold30d">) => {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(err?.error ?? "Gagal menambah produk");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("Produk baru ditambahkan");
      setAdding(false);
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const openEdit = (p: ProductDTO) => {
    setForm({
      stock: String(p.stock),
      priceShopee: String(p.priceShopee),
      priceTiktok: String(p.priceTiktok),
      cogs: String(p.cogs),
    });
    setEditing(p);
  };

  const lowStock = (products ?? []).filter((p) => p.stock > 0 && p.stock <= p.lowStockThreshold).length;
  const outStock = (products ?? []).filter((p) => p.stock <= 0).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 rounded-xl border p-4">
          <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-950">
            <Boxes className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Total Produk</p>
            <p className="text-xl font-bold">{formatNumber(products?.length ?? 0)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border p-4">
          <div className="rounded-xl bg-amber-50 p-2 text-amber-600 dark:bg-amber-950">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Perlu Restock</p>
            <p className="text-xl font-bold">{formatNumber(lowStock)}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border p-4">
          <div className="rounded-xl bg-red-50 p-2 text-red-600 dark:bg-red-950">
            <PackageX className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Stok Habis</p>
            <p className="text-xl font-bold">{formatNumber(outStock)}</p>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Stok berkurang otomatis setiap ada pesanan baru dari kedua marketplace.
        </p>
        <Button size="sm" onClick={() => setAdding(true)}>
          <Plus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Tambah Produk</span>
        </Button>
      </div>

      {isLoading ? (
        <LoadingRows rows={6} />
      ) : !products || products.length === 0 ? (
        <EmptyState
          icon={PackagePlus}
          title="Belum ada produk"
          description="Tambahkan produk pertamamu untuk mulai memantau stok."
        />
      ) : (
        <div className="rounded-xl border overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Produk</TableHead>
                <TableHead>Modal</TableHead>
                <TableHead>Harga Shopee</TableHead>
                <TableHead>Harga TikTok</TableHead>
                <TableHead>Terjual 30 Hari</TableHead>
                <TableHead>Stok</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <span className="block text-sm font-medium">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {p.sku} · {p.category}
                    </span>
                  </TableCell>
                  <TableCell className="tabular-nums">{formatIDR(p.cogs)}</TableCell>
                  <TableCell className="tabular-nums">{formatIDR(p.priceShopee)}</TableCell>
                  <TableCell className="tabular-nums">{formatIDR(p.priceTiktok)}</TableCell>
                  <TableCell className="tabular-nums">{formatNumber(p.sold30d ?? 0)}</TableCell>
                  <TableCell>
                    <StockStatus p={p} />
                  </TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => openEdit(p)}>
                      Ubah
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Dialog edit */}
      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-md">
          {editing && (
            <>
              <DialogHeader>
                <DialogTitle className="text-base">{editing.name}</DialogTitle>
                <DialogDescription>
                  Perubahan stok & harga berlaku untuk perhitungan profit berikutnya.
                </DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="f-stok">Stok gudang</Label>
                  <Input
                    id="f-stok"
                    type="number"
                    min={0}
                    value={form.stock}
                    onChange={(e) => setForm({ ...form, stock: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-cogs">Modal/unit</Label>
                  <Input
                    id="f-cogs"
                    type="number"
                    min={0}
                    value={form.cogs}
                    onChange={(e) => setForm({ ...form, cogs: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-hs">Harga Shopee</Label>
                  <Input
                    id="f-hs"
                    type="number"
                    min={0}
                    value={form.priceShopee}
                    onChange={(e) => setForm({ ...form, priceShopee: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="f-ht">Harga TikTok</Label>
                  <Input
                    id="f-ht"
                    type="number"
                    min={0}
                    value={form.priceTiktok}
                    onChange={(e) => setForm({ ...form, priceTiktok: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditing(null)}>
                  Batal
                </Button>
                <Button
                  onClick={() =>
                    saveProduct.mutate({
                      id: editing.id,
                      data: {
                        stock: Number(form.stock) || 0,
                        cogs: Number(form.cogs) || 0,
                        priceShopee: Number(form.priceShopee) || 0,
                        priceTiktok: Number(form.priceTiktok) || 0,
                      },
                    })
                  }
                  disabled={saveProduct.isPending}
                >
                  <Save className="h-4 w-4" aria-hidden />
                  Simpan
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog tambah */}
      <AddProductDialog
        open={adding}
        onOpenChange={setAdding}
        onSubmit={(data) => createProduct.mutate(data)}
        pending={createProduct.isPending}
      />
    </div>
  );
}

function AddProductDialog({
  open,
  onOpenChange,
  onSubmit,
  pending,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit: (data: Omit<ProductDTO, "id" | "isActive" | "sold30d">) => void;
  pending: boolean;
}) {
  const [form, setForm] = useState({
    sku: "",
    name: "",
    category: "",
    cogs: "",
    priceShopee: "",
    priceTiktok: "",
    stock: "",
  });

  const submit = () => {
    onSubmit({
      sku: form.sku.trim() || `SKU-${Date.now().toString().slice(-6)}`,
      name: form.name.trim(),
      category: form.category.trim() || "Lainnya",
      cogs: Number(form.cogs) || 0,
      priceShopee: Number(form.priceShopee) || 0,
      priceTiktok: Number(form.priceTiktok) || 0,
      stock: Number(form.stock) || 0,
      lowStockThreshold: 5,
    });
    setForm({ sku: "", name: "", category: "", cogs: "", priceShopee: "", priceTiktok: "", stock: "" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Tambah Produk Baru</DialogTitle>
          <DialogDescription>
            Produk ini akan dipantau stoknya dan dipakai menghitung profit.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2 space-y-1.5">
            <Label htmlFor="a-nama">Nama produk *</Label>
            <Input
              id="a-nama"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="contoh: Kemeja Flanel Premium"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-sku">SKU</Label>
            <Input
              id="a-sku"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="otomatis bila kosong"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-kat">Kategori</Label>
            <Input
              id="a-kat"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="Pakaian"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-modal">Modal/unit</Label>
            <Input
              id="a-modal"
              type="number"
              min={0}
              value={form.cogs}
              onChange={(e) => setForm({ ...form, cogs: e.target.value })}
              placeholder="50000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-stok">Stok awal</Label>
            <Input
              id="a-stok"
              type="number"
              min={0}
              value={form.stock}
              onChange={(e) => setForm({ ...form, stock: e.target.value })}
              placeholder="20"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-hs">Harga Shopee</Label>
            <Input
              id="a-hs"
              type="number"
              min={0}
              value={form.priceShopee}
              onChange={(e) => setForm({ ...form, priceShopee: e.target.value })}
              placeholder="99000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="a-ht">Harga TikTok</Label>
            <Input
              id="a-ht"
              type="number"
              min={0}
              value={form.priceTiktok}
              onChange={(e) => setForm({ ...form, priceTiktok: e.target.value })}
              placeholder="95000"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Batal
          </Button>
          <Button onClick={submit} disabled={pending || !form.name.trim()}>
            <Plus className="h-4 w-4" aria-hidden />
            Tambah
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

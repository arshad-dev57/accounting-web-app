'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  Warehouse,
} from 'lucide-react';
import { productService, type Product } from '../../api/product/route';
import { stockService } from '../../api/stock/routes';
import { effectiveLocationId } from '@/lib/location-service';
import {
  DEFAULT_PRODUCT_PAGE_SIZE,
  PRODUCT_BULK_PAGE_SIZE_OPTIONS,
} from '@/lib/product-pagination';

type LocationOption = { id: string; name: string };

function productId(p: { id?: string; _id?: string } | null | undefined) {
  return p?.id || p?._id || '';
}

function stockOf(p: Product) {
  return Number(p.currentStock ?? p.locationStock ?? 0);
}

export default function DirectStockingPanel({
  locations,
  preferredLocationId,
  onAdjusted,
}: {
  locations: LocationOption[];
  preferredLocationId?: string;
  onAdjusted?: () => void;
}) {
  const [warehouseId, setWarehouseId] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: DEFAULT_PRODUCT_PAGE_SIZE,
    total: 0,
    pages: 0,
    hasNext: false,
    hasPrev: false,
  });
  /** Qty to apply per product (defaults to 1) */
  const [qtyById, setQtyById] = useState<Record<string, string>>({});
  /** Product currently being adjusted */
  const [busyId, setBusyId] = useState<string | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    if (preferredLocationId) setWarehouseId(preferredLocationId);
  }, [preferredLocationId]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPagination((p) => (p.page === 1 ? p : { ...p, page: 1 }));
    }, 300);
    return () => window.clearTimeout(t);
  }, [search]);

  const fetchProducts = useCallback(async (page: number, limit: number, searchTerm: string, locId: string) => {
    const seq = ++requestSeq.current;
    setLoading(true);
    try {
      const loc = effectiveLocationId(locId) || undefined;
      const res = await productService.getProducts({
        page,
        limit,
        search: searchTerm || undefined,
        locationId: loc,
        scope: 'company',
        sortBy: 'name',
        sortOrder: 'asc',
      });
      if (seq !== requestSeq.current) return;
      const rows = (res.data || []).filter((p) => p.trackInventory !== false);
      setProducts(rows);
      setPagination({
        page: res.pagination?.page || page,
        limit: res.pagination?.limit || limit,
        total: res.pagination?.total || rows.length,
        pages: res.pagination?.pages || 1,
        hasNext: Boolean(res.pagination?.hasNext),
        hasPrev: Boolean(res.pagination?.hasPrev),
      });
    } catch (e: any) {
      if (seq !== requestSeq.current) return;
      toast.error(e.message || 'Failed to load products');
      setProducts([]);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchProducts(pagination.page, pagination.limit, debouncedSearch, warehouseId);
  }, [fetchProducts, pagination.page, pagination.limit, debouncedSearch, warehouseId]);

  const setQty = (id: string, value: string) => {
    setQtyById((prev) => ({ ...prev, [id]: value }));
  };

  const qtyFor = (id: string) => {
    const raw = qtyById[id];
    if (raw === undefined || raw === '') return 1;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };

  const applyAdjust = async (product: Product, direction: 'in' | 'out') => {
    const id = productId(product);
    if (!id || busyId) return;

    const qty = qtyFor(id);
    if (!(qty > 0)) {
      toast.error('Enter a quantity greater than 0');
      return;
    }

    const current = stockOf(product);
    if (direction === 'out' && qty > current) {
      toast.error(`Only ${current} in stock for ${product.name}`);
      return;
    }

    setBusyId(id);
    const loc = effectiveLocationId(warehouseId) || undefined;
    const today = new Date().toISOString().slice(0, 10);
    const ref = `ADJ-${direction === 'in' ? 'IN' : 'OUT'}-${Date.now().toString().slice(-8)}`;

    try {
      if (direction === 'in') {
        await stockService.addStock({
          productId: id,
          stockType: 'bulk',
          quantity: qty,
          unitName: product.stockUnitName || product.stockUnit || 'Pcs',
          stockSourceReason: 'physical_adjustment_in',
          reference: ref,
          notes: 'Direct stocking (+)',
          locationId: loc,
          movementDate: today,
          idempotencyKey: `${ref}-${id}`,
        });
      } else {
        await stockService.removeStock({
          productId: id,
          quantity: qty,
          stockOutReason: 'physical_adjustment_out',
          reference: ref,
          notes: 'Direct stocking (−)',
          locationId: loc,
          movementDate: today,
        });
      }

      const delta = direction === 'in' ? qty : -qty;
      setProducts((prev) =>
        prev.map((p) => {
          if (productId(p) !== id) return p;
          const next = Math.max(0, stockOf(p) + delta);
          return { ...p, currentStock: next, locationStock: next };
        })
      );
      toast.success(
        direction === 'in'
          ? `Added ${qty} to ${product.name}`
          : `Removed ${qty} from ${product.name}`
      );
      // Keep qty at 1 for the next click so repeat adjustments stay fast
      setQtyById((prev) => ({ ...prev, [id]: '1' }));
      onAdjusted?.();
    } catch (e: any) {
      toast.error(e.message || 'Stock adjustment failed');
    } finally {
      setBusyId(null);
    }
  };

  const field =
    'w-full h-11 pl-9 pr-3 border border-gray-200 rounded-xl text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-400';

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 min-w-[180px]">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">Warehouse</label>
          <div className="relative">
            <Warehouse className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <select
              value={warehouseId}
              onChange={(e) => {
                setWarehouseId(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              className={field}
            >
              <option value="">Default warehouse</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex-[1.4] min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">Search products</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPagination((p) => ({ ...p, page: 1 }));
              }}
              placeholder="Name, SKU…"
              className={field}
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Click <strong className="text-emerald-700">+</strong> to add stock or{' '}
        <strong className="text-red-600">−</strong> to remove. Set the quantity first (default 1).
      </p>

      <div className="overflow-x-auto rounded-xl border border-gray-100">
        <table className="w-full text-sm min-w-[720px]">
          <thead>
            <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
              <th className="text-left font-semibold px-4 py-3">Item</th>
              <th className="text-left font-semibold px-4 py-3">SKU</th>
              <th className="text-center font-semibold px-4 py-3">Stock</th>
              <th className="text-center font-semibold px-4 py-3">Qty</th>
              <th className="text-center font-semibold px-4 py-3">Adjust</th>
            </tr>
          </thead>
          <tbody>
            {loading && products.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                  Loading products…
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-slate-400">
                  <Package className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  No products found
                </td>
              </tr>
            ) : (
              products.map((product) => {
                const id = productId(product);
                const stock = stockOf(product);
                const busy = busyId === id;
                const unit = product.stockUnitName || product.stockUnit || 'Pcs';
                return (
                  <tr key={id} className="border-t border-gray-100 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden flex-shrink-0">
                          {product.mainImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={product.mainImage} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-800 truncate">{product.name}</p>
                          <p className="text-[11px] text-slate-400">{unit}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{product.sku || '—'}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex min-w-[2.75rem] justify-center px-2.5 py-1 rounded-full text-sm font-semibold ${
                          stock <= 0
                            ? 'bg-red-50 text-red-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {stock}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min="0.01"
                        step={product.allowFractionalQty ? 'any' : '1'}
                        value={qtyById[id] ?? '1'}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => setQty(id, e.target.value)}
                        disabled={busy}
                        className="w-20 h-9 px-2 border border-gray-200 rounded-lg text-sm text-center outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          title="Remove stock"
                          disabled={busy || stock <= 0}
                          onClick={() => void applyAdjust(product, 'out')}
                          className="inline-flex w-9 h-9 items-center justify-center rounded-lg bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Minus className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          title="Add stock"
                          disabled={busy}
                          onClick={() => void applyAdjust(product, 'in')}
                          className="inline-flex w-9 h-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {(pagination.pages > 1 || pagination.total > 0) && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <p className="text-[10px] md:text-sm text-gray-500 text-center sm:text-left">
            {pagination.total === 0
              ? 'No products'
              : `Showing ${(pagination.page - 1) * pagination.limit + 1} – ${Math.min(
                  pagination.page * pagination.limit,
                  pagination.total
                )} of ${pagination.total} products`}
          </p>
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <div className="flex gap-1 md:gap-2">
              <button
                type="button"
                onClick={() => setPagination((p) => ({ ...p, page: Math.max(1, p.page - 1) }))}
                disabled={!pagination.hasPrev || loading}
                className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5 md:w-4 md:h-4" />
              </button>
              <span className="px-2 md:px-4 py-1 md:py-2 bg-[#014582]/10 text-[#014582] font-semibold rounded-lg text-xs md:text-sm">
                {pagination.page} / {Math.max(pagination.pages, 1)}
              </span>
              <button
                type="button"
                onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
                disabled={!pagination.hasNext || loading}
                className="p-1.5 md:p-2 border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
              </button>
            </div>
            <div className="flex items-center gap-1 border-l border-gray-200 pl-2 ml-1">
              <span className="text-[10px] md:text-xs text-gray-400 font-medium mr-0.5">Load</span>
              {PRODUCT_BULK_PAGE_SIZE_OPTIONS.map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setPagination((p) => ({ ...p, page: 1, limit: size }))}
                  title={`Fetch ${size} products`}
                  className={`px-2.5 py-1.5 text-xs font-bold rounded-lg border transition-all ${
                    pagination.limit === size
                      ? 'bg-[#014582] text-white border-[#014582]'
                      : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {size}
                </button>
              ))}
              {pagination.limit !== DEFAULT_PRODUCT_PAGE_SIZE && (
                <button
                  type="button"
                  onClick={() =>
                    setPagination((p) => ({ ...p, page: 1, limit: DEFAULT_PRODUCT_PAGE_SIZE }))
                  }
                  className="px-2 py-1.5 text-[10px] font-bold text-[#014582] hover:underline"
                  title="Back to 20 per page"
                >
                  20
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

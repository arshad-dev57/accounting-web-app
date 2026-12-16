'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  ArrowLeftRight,
  Calendar,
  Download,
  FileText,
  Home,
  Info,
  Loader2,
  Package,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Warehouse,
} from 'lucide-react';
import { stockService, type StockMovement } from '../../api/stock/routes';
import { productService, type Product } from '../../api/product/route';
import { supplierService, type Supplier } from '../../api/supplier/route';
import { apiClient } from '@/lib/api-client';
import { useLocation } from '@/lib/location-context';
import { effectiveLocationId } from '@/lib/location-service';
import { useCurrency } from '@/lib/currency-context';
import ProductPickerModal, {
  type PickerProduct,
} from '@/components/warehouse/ProductPickerModal';
import DirectStockingPanel from '@/components/warehouse/DirectStockingPanel';

type Direction = 'in' | 'out';
type PageMode = Direction | 'direct';

type LineItem = {
  key: string;
  product: Product;
  qty: string;
  unit: string;
  rate: string;
};

function pid(p: { id?: string; _id?: string } | null | undefined) {
  return p?.id || p?._id || '';
}

function nextReference(direction: Direction) {
  const y = new Date().getFullYear();
  const n = String(Math.floor(100000 + Math.random() * 900000)).slice(0, 6);
  return `${direction === 'in' ? 'SI' : 'SO'}-${y}-${n}`;
}

function toProduct(raw: PickerProduct | Product): Product {
  return {
    ...(raw as Product),
    id: pid(raw),
    _id: pid(raw),
    name: raw.name,
    sku: raw.sku,
    currentStock: Number(raw.currentStock ?? raw.locationStock ?? 0),
    costPrice: Number((raw as Product).costPrice ?? (raw as PickerProduct).averageCost ?? 0),
    stockUnitName: raw.stockUnitName || (raw as Product).stockUnit || 'Pcs',
  } as Product;
}

function ItemSearch({
  locationId,
  mode,
  excludeIds,
  onSelect,
}: {
  locationId?: string;
  mode: Direction;
  excludeIds: string[];
  onSelect: (p: Product) => void;
}) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<Product[]>([]);

  const search = useCallback(
    async (value: string) => {
      setQ(value);
      if (value.trim().length < 2) {
        setRows([]);
        setOpen(false);
        return;
      }
      setLoading(true);
      setOpen(true);
      try {
        const loc = effectiveLocationId(locationId);
        const result = await productService.getProducts({
          search: value.trim(),
          limit: 12,
          locationId: loc || undefined,
          scope: mode === 'in' ? 'company' : undefined,
        });
        const list = (Array.isArray(result.data) ? result.data : []).filter(
          (p) => !excludeIds.includes(pid(p))
        );
        setRows(list);
      } catch {
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [excludeIds, locationId, mode]
  );

  return (
    <div className="relative min-w-[220px]">
      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
      <input
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder="Search item / SKU"
        className="w-full pl-8 pr-8 py-2 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
      />
      {loading && <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 animate-spin text-gray-400" />}
      {open && (
        <div className="absolute z-40 left-0 right-0 mt-1 bg-white border border-gray-200 rounded-xl shadow-lg max-h-56 overflow-y-auto">
          {rows.length === 0 && !loading ? (
            <p className="px-3 py-3 text-xs text-gray-400">No products found</p>
          ) : (
            rows.map((p) => (
              <button
                key={pid(p)}
                type="button"
                onClick={() => {
                  onSelect(p);
                  setQ('');
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2.5 hover:bg-blue-50 border-b border-gray-50 last:border-0"
              >
                <p className="text-sm font-medium text-gray-800">{p.name}</p>
                <p className="text-[11px] text-gray-400 font-mono">{p.sku}</p>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function StockMovementPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locations, locationIdForApi } = useLocation();
  const { formatAmount, code } = useCurrency();

  const urlMode = searchParams.get('mode');
  const initialMode: PageMode =
    urlMode === 'direct' || urlMode === 'out' || urlMode === 'in' ? urlMode : 'in';

  const [mode, setMode] = useState<PageMode>(initialMode);
  const direction: Direction = mode === 'out' ? 'out' : 'in';
  const [warehouseId, setWarehouseId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState(() => nextReference('in'));
  const [purpose, setPurpose] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<LineItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(true);

  const [stockInReasons, setStockInReasons] = useState<
    Array<{ value: string; label: string; requiresSupplier?: boolean; requiresBankAccount?: boolean }>
  >([]);
  const [stockOutReasons, setStockOutReasons] = useState<Array<{ value: string; label: string }>>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [supplierId, setSupplierId] = useState('');
  const [bankAccountId, setBankAccountId] = useState('');

  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useEffect(() => {
    if (locationIdForApi) setWarehouseId(locationIdForApi);
  }, [locationIdForApi]);

  useEffect(() => {
    if (urlMode === 'direct' || urlMode === 'out' || urlMode === 'in') {
      setMode(urlMode);
    }
  }, [urlMode]);

  const changeMode = (nextMode: PageMode) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextMode === 'in') params.delete('mode');
    else params.set('mode', nextMode);
    const qs = params.toString();
    router.replace(qs ? `/warehouse/stock-movement?${qs}` : '/warehouse/stock-movement', {
      scroll: false,
    });
    if (nextMode === mode) return;
    setMode(nextMode);
    if (nextMode === 'direct') return;
    setReference(nextReference(nextMode));
    setPurpose('');
    setLines([]);
    setError('');
  };

  useEffect(() => {
    void (async () => {
      try {
        const [reasons, sup, bank] = await Promise.all([
          stockService.getReasons(),
          supplierService.getSuppliers({ limit: 200 }),
          apiClient.get('/api/bank-accounts?limit=100&status=Active'),
        ]);
        setStockInReasons(reasons.stockIn || []);
        setStockOutReasons(reasons.stockOut || []);
        setSuppliers(sup.data || []);
        const banks = bank.data?.data || [];
        setBankAccounts(Array.isArray(banks) ? banks : []);
      } catch (e) {
        console.error(e);
      }
    })();
  }, []);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await stockService.getMovements({
        limit: 80,
        locationId: effectiveLocationId(warehouseId) || undefined,
      });
      setMovements(res.data || []);
    } catch (e) {
      console.error(e);
    } finally {
      setHistoryLoading(false);
    }
  }, [warehouseId]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const purposeMeta = stockInReasons.find((r) => r.value === purpose);
  const excludeIds = useMemo(() => lines.map((l) => pid(l.product)).filter(Boolean), [lines]);

  const addProduct = (raw: PickerProduct | Product) => {
    const product = toProduct(raw);
    const id = pid(product);
    if (!id) return;
    if (lines.some((l) => pid(l.product) === id)) {
      toast.error('Item already added');
      return;
    }
    if (product.trackInventory === false) {
      toast.error('This product does not track inventory');
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        key: `${id}-${Date.now()}`,
        product,
        qty: '',
        unit: product.stockUnitName || product.stockUnit || 'Pcs',
        rate: product.costPrice ? String(product.costPrice) : '',
      },
    ]);
    setError('');
  };

  const updateLine = (key: string, patch: Partial<LineItem>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const totals = useMemo(() => {
    const value = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
    return { count: lines.length, value };
  }, [lines]);

  const warehouseName = (id: string) =>
    locations.find((l) => l.id === id)?.name || '—';

  const recentDocs = useMemo(() => {
    const map = new Map<
      string,
      { date: string; reference: string; type: string; warehouse: string; user: string }
    >();
    for (const m of movements) {
      const day = (m.movementDate || m.createdAt || '').slice(0, 10);
      const ref = m.reference || m.productName || (m as any).id || m._id;
      const key = `${m.type}-${ref}-${day}`;
      if (!map.has(key)) {
        const creator = (m as any).creator;
        const user =
          m.createdBy?.name ||
          (creator
            ? `${creator.firstName || ''} ${creator.lastName || ''}`.trim()
            : '') ||
          '—';
        map.set(key, {
          date: day,
          reference: m.reference || '—',
          type: m.type,
          warehouse: warehouseName(m.locationId || ''),
          user,
        });
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [movements, locations]);

  const monthStats = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    let inn = 0;
    let out = 0;
    const days = Array.from({ length: 7 }, () => 0);
    for (const m of movements) {
      const d = m.movementDate || m.createdAt || '';
      const val = Number(m.totalValue ?? Number(m.quantity || 0) * Number(m.unitCost || 0));
      if (d.startsWith(ym)) {
        if (m.type === 'stock_in') inn += val || Number(m.quantity || 0);
        else out += val || Number(m.quantity || 0);
      }
      const diff = Math.round((now.getTime() - new Date(d).getTime()) / 86400000);
      if (diff >= 0 && diff < 7) days[6 - diff] += val || Number(m.quantity || 0);
    }
    return { inn, out, days };
  }, [movements]);

  const save = async () => {
    const loc = effectiveLocationId(warehouseId);
    if (!loc || !locations.some((location) => location.id === loc)) {
      setError('Select a warehouse for this stock entry');
      return;
    }
    if (!date) {
      setError('Date is required');
      return;
    }
    if (!reference.trim()) {
      setError('Reference No. is required');
      return;
    }
    if (!purpose) {
      setError('Purpose is required');
      return;
    }
    if (!lines.length) {
      setError('Add at least one item');
      return;
    }
    if (direction === 'in' && purposeMeta?.requiresSupplier && !supplierId) {
      setError('Supplier is required for this purpose');
      return;
    }
    if (direction === 'in' && purposeMeta?.requiresBankAccount && !bankAccountId) {
      setError('Bank account is required for this purpose');
      return;
    }
    for (const line of lines) {
      if (!(Number(line.qty) > 0)) {
        setError(`Enter quantity for ${line.product.name}`);
        return;
      }
      if (direction === 'out' && Number(line.qty) > Number(line.product.currentStock || 0)) {
        setError(`Insufficient stock for ${line.product.name}`);
        return;
      }
    }

    setSaving(true);
    setError('');
    const supplier = suppliers.find((s) => pid(s as any) === supplierId);
    const failures: string[] = [];
    let ok = 0;

    try {
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        try {
          if (direction === 'in') {
            await stockService.addStock({
              productId: pid(line.product),
              stockType: 'bulk',
              quantity: Number(line.qty),
              unitName: line.unit,
              unitCost: line.rate ? Number(line.rate) : undefined,
              stockSourceReason: purpose,
              supplierId: supplierId || undefined,
              supplierName: supplier?.name,
              bankAccountId: bankAccountId || undefined,
              reference: reference.trim(),
              notes: notes || undefined,
              locationId: loc,
              movementDate: date,
              idempotencyKey: `${reference.trim()}-${pid(line.product)}-${i}`,
            });
          } else {
            await stockService.removeStock({
              productId: pid(line.product),
              quantity: Number(line.qty),
              stockOutReason: purpose,
              reference: reference.trim(),
              notes: notes || undefined,
              unitCost: line.rate ? Number(line.rate) : undefined,
              locationId: loc,
              movementDate: date,
            });
          }
          ok += 1;
        } catch (e: any) {
          failures.push(`${line.product.name}: ${e.message || 'Failed'}`);
        }
      }

      if (failures.length) {
        const msg = `${ok} saved, ${failures.length} failed. ${failures[0]}`;
        setError(msg);
        toast.error(msg);
      } else {
        toast.success(direction === 'in' ? 'Stock entry saved' : 'Stock out saved');
        setLines([]);
        setNotes('');
        setReference(nextReference(direction));
        void fetchHistory();
      }
    } finally {
      setSaving(false);
    }
  };

  const field =
    'w-full h-11 pl-9 pr-3 border border-gray-200 rounded-xl text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-400';

  const maxDay = Math.max(...monthStats.days, 1);
  const spark = monthStats.days
    .map((v, i) => `${(i / 6) * 220},${48 - (v / maxDay) * 36}`)
    .join(' ');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <ArrowLeftRight className="w-6 h-6 text-blue-600" />
            Stock Entry
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Material Receipt, Material Issue, or Stock Reconciliation for a warehouse.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowHistory(true);
            document.getElementById('recent-stock-entries')?.scrollIntoView({ behavior: 'smooth' });
          }}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-blue-200 text-sm font-medium text-blue-700 bg-white hover:bg-blue-50"
        >
          <Download className="w-4 h-4" />
          View Stock Ledger Entries
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => changeMode('in')}
          className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold ${
            mode === 'in' ? 'bg-blue-600 text-white shadow-sm' : 'bg-white border border-gray-200 text-slate-600'
          }`}
        >
          ↓ Material Receipt
        </button>
        <button
          type="button"
          onClick={() => changeMode('out')}
          className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold ${
            mode === 'out' ? 'bg-blue-600 text-white shadow-sm' : 'bg-white border border-gray-200 text-slate-600'
          }`}
        >
          ↑ Material Issue
        </button>
        <button
          type="button"
          onClick={() => changeMode('direct')}
          className={`inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold ${
            mode === 'direct' ? 'bg-blue-600 text-white shadow-sm' : 'bg-white border border-gray-200 text-slate-600'
          }`}
        >
          <Package className="w-4 h-4" />
          Stock Reconciliation
        </button>
      </div>

      {mode === 'direct' ? (
        <DirectStockingPanel
          locations={locations.map((l) => ({ id: l.id, name: l.name }))}
          preferredLocationId={warehouseId || locationIdForApi || undefined}
          onAdjusted={() => void fetchHistory()}
        />
      ) : (
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          <div>
            <label htmlFor="stock-entry-warehouse" className="block text-xs font-semibold text-slate-600 mb-1.5">Warehouse *</label>
            <div className="relative">
              <Home className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select id="stock-entry-warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className={field} required>
                <option value="">Select warehouse</option>
                {locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Date *</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Reference No. *</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-medium">#</span>
              <input value={reference} onChange={(e) => setReference(e.target.value)} className={field} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5 flex items-center gap-1">
              Purpose <Info className="w-3 h-3 text-slate-400" />
            </label>
            <div className="relative">
              <Warehouse className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <select value={purpose} onChange={(e) => setPurpose(e.target.value)} className={field}>
                <option value="">Select posting purpose</option>
                {(direction === 'in' ? stockInReasons : stockOutReasons).map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.value === 'opening_stock' ? 'Opening Balance' : r.label}
                  </option>
                ))}
              </select>
            </div>
            {purpose === 'opening_stock' && (
              <p className="mt-2 text-xs text-slate-600">Use for initial stock. Valued entries post to opening equity.</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">Notes (Optional)</label>
            <div className="relative">
              <StickyNote className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason or source document"
                className={field}
              />
            </div>
          </div>
        </div>

        {direction === 'in' && (purposeMeta?.requiresSupplier || purposeMeta?.requiresBankAccount) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {purposeMeta?.requiresSupplier && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Supplier *</label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full h-11 px-3 border border-gray-200 rounded-xl text-sm bg-white"
                >
                  <option value="">Select supplier…</option>
                  {suppliers.map((s) => (
                    <option key={pid(s as any)} value={pid(s as any)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {purposeMeta?.requiresBankAccount && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">Bank account *</label>
                <select
                  value={bankAccountId}
                  onChange={(e) => setBankAccountId(e.target.value)}
                  className="w-full h-11 px-3 border border-gray-200 rounded-xl text-sm bg-white"
                >
                  <option value="">Select bank…</option>
                  {bankAccounts.map((b: any) => (
                    <option key={b.id || b._id} value={b.id || b._id}>
                      {b.accountName} — {b.bankName}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-xl px-3 py-2">{error}</div>
        )}

        <div className="overflow-x-auto rounded-xl border border-gray-100">
          <table className="w-full text-sm min-w-[860px]">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wide">
                <th className="text-left font-semibold px-4 py-3 w-10">#</th>
                <th className="text-left font-semibold px-4 py-3">Item</th>
                <th className="text-left font-semibold px-4 py-3">Available Stock</th>
                <th className="text-left font-semibold px-4 py-3">Qty *</th>
                <th className="text-left font-semibold px-4 py-3">Unit</th>
                <th className="text-left font-semibold px-4 py-3">Rate (Optional)</th>
                <th className="text-right font-semibold px-4 py-3">Total</th>
                <th className="text-center font-semibold px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6">
                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                      <ItemSearch
                        locationId={warehouseId}
                        mode={direction}
                        excludeIds={excludeIds}
                        onSelect={addProduct}
                      />
                      <span className="text-xs text-slate-400">or</span>
                      <button
                        type="button"
                        onClick={() => setPickerOpen(true)}
                        className="text-sm text-blue-600 font-medium hover:underline"
                      >
                        browse catalog
                      </button>
                    </div>
                  </td>
                </tr>
              )}
              {lines.map((line, idx) => {
                const avail = Number(line.product.currentStock ?? line.product.locationStock ?? 0);
                const total = (Number(line.qty) || 0) * (Number(line.rate) || 0);
                const units = Array.from(
                  new Set(
                    [
                      line.product.stockUnitName,
                      line.product.stockUnit,
                      line.product.purchaseUnitName,
                      'Pcs',
                      'Box',
                      'Kg',
                      'Ltr',
                    ].filter(Boolean) as string[]
                  )
                );
                return (
                  <tr key={line.key} className="border-t border-gray-100">
                    <td className="px-4 py-3 text-slate-500">{idx + 1}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center overflow-hidden">
                          {line.product.mainImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={line.product.mainImage} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <Package className="w-5 h-5 text-slate-400" />
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800">{line.product.name}</p>
                          <p className="text-xs text-slate-400">SKU: {line.product.sku}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex min-w-[2.5rem] justify-center px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-600 text-sm font-semibold">
                        {avail}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="0"
                        step={line.product.allowFractionalQty ? 'any' : '1'}
                        value={line.qty}
                        onChange={(e) => updateLine(line.key, { qty: e.target.value })}
                        className="w-24 h-10 px-3 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={line.unit}
                        onChange={(e) => updateLine(line.key, { unit: e.target.value })}
                        className="h-10 px-3 border border-gray-200 rounded-lg text-sm bg-white"
                      >
                        {units.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.rate}
                        onChange={(e) => updateLine(line.key, { rate: e.target.value })}
                        className="w-28 h-10 px-3 border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-slate-800">
                      {total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((l) => l.key !== line.key))}
                        className="inline-flex w-9 h-9 items-center justify-center rounded-lg bg-red-50 text-red-500 hover:bg-red-100"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-blue-200 text-sm font-semibold text-blue-700 bg-white hover:bg-blue-50"
          >
            <Plus className="w-4 h-4" />
            Add Item
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-500">
              Total Items: <strong className="text-slate-800">{totals.count}</strong>
            </span>
            <div className="h-11 px-4 rounded-xl bg-blue-50 border border-blue-100 flex items-center gap-2 text-sm">
              <span className="text-slate-500">Grand Total:</span>
              <strong className="text-slate-900">
                {totals.value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {code}
              </strong>
            </div>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {direction === 'in' ? 'Post Material Receipt' : 'Post Material Issue'}
            </button>
          </div>
        </div>
      </div>
      )}

      <div id="recent-stock-entries" className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 flex items-center justify-between border-b border-gray-100">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-slate-100 inline-flex items-center justify-center text-xs">⏱</span>
              Recent Stock Entries
            </h3>
            <button type="button" onClick={() => setShowHistory((v) => !v)} className="text-sm text-blue-600 font-medium">
              View All →
            </button>
          </div>
          {historyLoading ? (
            <div className="p-10 text-center text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
              Loading…
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-xs uppercase text-slate-400">
                    <th className="text-left px-5 py-2 font-semibold">Date</th>
                    <th className="text-left px-5 py-2 font-semibold">Reference No.</th>
                    <th className="text-left px-5 py-2 font-semibold">Type</th>
                    <th className="text-left px-5 py-2 font-semibold">Warehouse</th>
                    <th className="text-left px-5 py-2 font-semibold">User</th>
                  </tr>
                </thead>
                <tbody>
                  {(showHistory ? recentDocs : recentDocs.slice(0, 5)).map((row, i) => (
                    <tr key={`${row.reference}-${i}`} className="border-t border-gray-50">
                      <td className="px-5 py-3 text-slate-600">
                        {row.date ? new Date(row.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-800">{row.reference}</td>
                      <td className="px-5 py-3">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            row.type === 'stock_in' ? 'text-emerald-700 bg-emerald-50' : 'text-red-600 bg-red-50'
                          }`}
                        >
                          {row.type === 'stock_in' ? 'Stock In' : 'Stock Out'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-slate-600">{row.warehouse}</td>
                      <td className="px-5 py-3 text-slate-600">{row.user}</td>
                    </tr>
                  ))}
                  {recentDocs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-slate-400">
                        No stock entries yet
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h3 className="font-semibold text-slate-800 mb-4">Stock Summary</h3>
          <div className="grid grid-cols-3 gap-3 mb-4">
            <div className="rounded-xl border border-gray-100 p-3">
              <p className="text-[11px] text-slate-500">Total Stock Value</p>
              <p className="text-lg font-bold text-slate-800 mt-1">
                {formatAmount(monthStats.inn + Math.max(0, monthStats.inn - monthStats.out), { decimals: 0 })}
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 p-3">
              <p className="text-[11px] text-slate-500">Total Stock In (This Month)</p>
              <p className="text-lg font-bold text-emerald-600 mt-1">{formatAmount(monthStats.inn, { decimals: 0 })}</p>
            </div>
            <div className="rounded-xl border border-red-50 p-3">
              <p className="text-[11px] text-slate-500">Total Stock Out (This Month)</p>
              <p className="text-lg font-bold text-red-500 mt-1">{formatAmount(monthStats.out, { decimals: 0 })}</p>
            </div>
          </div>
          <svg viewBox="0 0 220 56" className="w-full h-16 text-blue-500">
            <polyline fill="none" stroke="currentColor" strokeWidth="2.5" points={spark} />
          </svg>
        </div>
      </div>

      <ProductPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        locationId={effectiveLocationId(warehouseId) || undefined}
        scope={direction === 'in' ? 'company' : 'location'}
        excludeProductIds={excludeIds}
        title="Add item"
        onSelect={(p) => addProduct(p)}
      />
    </div>
  );
}

export default function StockMovementPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 flex justify-center">
          <Loader2 className="w-8 h-8 animate-spin text-[#014582]" />
        </div>
      }
    >
      <StockMovementPageInner />
    </Suspense>
  );
}

export { StockMovementPage };

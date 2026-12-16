'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, Loader2, RefreshCw, Search } from 'lucide-react';
import { ReportPagination } from '@/components/warehouse/ReportPagination';
import { DEFAULT_PRODUCT_PAGE_SIZE } from '@/lib/product-pagination';
import { apiClient } from '@/lib/api-client';
import { useLocation } from '@/lib/location-context';
import { useCompany } from '@/lib/company-context';
import { usePermissions } from '@/lib/usePermissions';
import { loadCurrencyLocal } from '../../../lib/currency-service';

type ValuationItem = {
  id: string;
  name: string;
  sku: string;
  category: string;
  qty: number;
  unitCost: number;
  sellingPrice: number;
  totalCostValue: number;
  sellingValue: number;
  potentialProfit: number;
  profitMargin: string | number;
  status: string;
};

type ValuationSummary = {
  totalItems: number;
  totalQty: number;
  totalCostValue: number;
  totalSellingValue: number;
  totalPotentialProfit: number;
  lowStockCount: number;
  overStockCount: number;
};

const qtyFmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });

function formatMoney(amount: number) {
  const { code, symbol } = loadCurrencyLocal();
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency: code || 'PKR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount || 0);
  } catch {
    return `${symbol} ${(amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  }
}

function statusLabel(status: string) {
  if (status === 'LOW') return 'Below Min';
  if (status === 'OVER') return 'Above Max';
  return 'Normal';
}

function statusClass(status: string) {
  if (status === 'LOW') return 'bg-amber-50 text-amber-800 ring-1 ring-amber-200';
  if (status === 'OVER') return 'bg-violet-50 text-violet-800 ring-1 ring-violet-200';
  return 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200';
}

function exportCsv(items: ValuationItem[], warehouse: string) {
  const rows = [
    ['Warehouse', 'Item', 'SKU', 'Item Group', 'Qty', 'Valuation Rate', 'Stock Value', 'Selling Rate', 'Selling Value', 'Margin', 'Status'],
    ...items.map((item) => [
      warehouse,
      item.name,
      item.sku,
      item.category || '',
      item.qty,
      item.unitCost,
      item.totalCostValue,
      item.sellingPrice,
      item.sellingValue,
      item.potentialProfit,
      statusLabel(item.status),
    ]),
  ];
  const csv = rows
    .map((row) =>
      row
        .map((cell) => {
          if (typeof cell === 'number') return String(cell);
          const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(String(cell)) ? `'${cell}` : String(cell);
          return `"${safe.replaceAll('"', '""')}"`;
        })
        .join(',')
    )
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'stock-valuation.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function InventoryValuationPage() {
  const { isAllCompanies } = useCompany();
  const { selectedLocationId, selectedLocation, locationIdForApi, isAllLocations, loading: locLoading } =
    useLocation();
  const { isAdmin, hasSubPageAccess, loading: permLoading } = usePermissions();
  const canView = isAdmin || hasSubPageAccess('warehouse', 'inventory-valuation');

  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [items, setItems] = useState<ValuationItem[]>([]);
  const [summary, setSummary] = useState<ValuationSummary | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PRODUCT_PAGE_SIZE);

  const warehouseLabel = isAllLocations
    ? 'All Warehouses'
    : selectedLocation?.name || 'Selected warehouse';

  const loadData = useCallback(async () => {
    if (!selectedLocationId && !isAllLocations) {
      setItems([]);
      setSummary(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category !== 'all') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      if (locationIdForApi) params.set('locationId', locationIdForApi);
      const response = await apiClient.get(
        `/api/warehouse/inventory/valuation?${params.toString()}`
      );
      if (response.success && response.data?.data) {
        setItems(response.data.data.items || []);
        setSummary(response.data.data.summary || null);
      } else {
        setItems([]);
        setSummary(null);
      }
    } catch (e) {
      console.error('Stock valuation load failed:', e);
      setItems([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [category, search, selectedLocationId, locationIdForApi, isAllLocations]);

  useEffect(() => {
    const t = setTimeout(() => void loadData(), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadData, search]);

  useEffect(() => {
    setCategory('all');
    setPage(1);
  }, [selectedLocationId]);

  useEffect(() => {
    setPage(1);
  }, [search, category, items]);

  const categories = useMemo(() => {
    const names = new Set(items.map((i) => i.category).filter(Boolean));
    return ['all', ...Array.from(names).sort()];
  }, [items]);
  const valuationPages = Math.max(1, Math.ceil(items.length / pageSize) || 1);
  const valuationPage = Math.min(page, valuationPages);
  const pageItems = items.slice((valuationPage - 1) * pageSize, valuationPage * pageSize);

  const canLoad =
    canView && !locLoading && !isAllCompanies && (!!selectedLocationId || isAllLocations);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Stock Valuation
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Stock value at valuation rate, with selling value and margin
          {warehouseLabel ? ` · ${warehouseLabel}` : ''}.
        </p>
      </header>

      {locLoading || permLoading ? (
        <p role="status" className="text-sm text-slate-600">
          Loading report access…
        </p>
      ) : !canLoad ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {!canView
            ? 'You don’t have access to this report.'
            : isAllCompanies
              ? 'Select one company to view stock valuation.'
              : 'Select a warehouse (or All Warehouses) to view valuation.'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                setSearch(query.trim());
              }}
            >
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Search items
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Name or item code"
                    className="h-9 w-56 rounded-lg border border-slate-300 pl-9 pr-3 font-normal"
                  />
                </div>
              </label>
              <label className="grid gap-1.5 text-sm font-medium text-slate-700">
                Item group
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-9 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2 font-normal"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c === 'all' ? 'All groups' : c}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="h-9 rounded-lg bg-[#014582] px-4 text-sm font-medium text-white hover:bg-blue-900"
              >
                Search
              </button>
            </form>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void loadData()}
                disabled={loading}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-50"
              >
                <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => exportCsv(items, warehouseLabel)}
                disabled={!items.length}
                className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-50"
              >
                <ArrowDownToLine className="size-4" aria-hidden />
                Export
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {[
              { label: 'Stock Value', value: formatMoney(summary?.totalCostValue || 0) },
              { label: 'Selling Value', value: formatMoney(summary?.totalSellingValue || 0) },
              { label: 'Margin', value: formatMoney(summary?.totalPotentialProfit || 0) },
              { label: 'Total Qty', value: qtyFmt.format(summary?.totalQty || 0) },
            ].map((card) => (
              <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{card.label}</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-busy={loading}>
            {loading ? (
              <div className="flex flex-col items-center gap-2 py-16 text-slate-500">
                <Loader2 className="size-7 animate-spin text-[#014582]" />
                <p className="text-sm">Loading stock valuation…</p>
              </div>
            ) : items.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-600">No items match these filters.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <caption className="sr-only">Stock valuation for {warehouseLabel}</caption>
                  <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-3">
                        Item
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Item Group
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Qty
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Valuation Rate
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Stock Value
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Selling Value
                      </th>
                      <th scope="col" className="px-4 py-3 text-right">
                        Margin
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3">
                        History
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pageItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <th scope="row" className="px-4 py-3 text-left font-medium text-slate-900">
                          <Link
                            href={`/warehouse/products/${encodeURIComponent(item.id)}`}
                            className="text-[#014582] hover:underline"
                          >
                            {item.name}
                          </Link>
                          <span className="mt-0.5 block text-xs font-normal text-slate-500 font-mono">
                            {item.sku}
                          </span>
                        </th>
                        <td className="px-4 py-3 text-slate-600">{item.category || '—'}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{qtyFmt.format(item.qty)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatMoney(item.unitCost)}</td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {formatMoney(item.totalCostValue)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatMoney(item.sellingValue)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-emerald-700">
                          {formatMoney(item.potentialProfit)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass(item.status)}`}
                          >
                            {statusLabel(item.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/warehouse/stock-ledger?productId=${encodeURIComponent(item.id)}`}
                            className="text-[#014582] hover:underline"
                          >
                            Ledger
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {!loading && (
            <ReportPagination
              page={valuationPage}
              pageSize={pageSize}
              total={items.length}
              noun="items"
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

export { InventoryValuationPage };

'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowDownToLine, ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { productService, type Product, type ProductListResponse } from '@/api/product/route';
import { useCompany } from '@/lib/company-context';
import { useLocation } from '@/lib/location-context';
import { usePermissions } from '@/lib/usePermissions';

const PAGE_SIZE = 50;
const quantity = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
type StockStatus = 'all' | 'in' | 'out';

function balanceOf(product: Product) {
  const onHand = product.currentStock ?? 0;
  const reserved = product.reservedStock ?? 0;
  const available = product.availableStock ?? Math.max(0, onHand - reserved);
  const defaultCost = product.averageCost != null && product.averageCost > 0
    ? product.averageCost
    : product.costPrice ?? 0;
  const value = product.fifoStockValue ?? onHand * defaultCost;
  return {
    onHand, reserved, available, value,
    unitCost: product.fifoStockValue == null ? defaultCost : (onHand ? value / onHand : 0),
    currency: product.fifoStockValue == null ? product.currencyCode : product.stockValueCurrency,
  };
}

function exportPage(products: Product[], warehouse: string) {
  const rows = [
    ['Warehouse', 'Item', 'SKU', 'Item group', 'Base unit', 'On hand', 'Reserved', 'Available', 'Unit cost', 'Stock value', 'Currency'],
    ...products.map((product) => {
      const { onHand, reserved, available, unitCost, value, currency } = balanceOf(product);
      return [warehouse, product.name, product.sku, product.categoryName || '', product.stockUnitName || '', onHand, reserved, available, unitCost, value, currency || ''];
    }),
  ];
  const csv = rows.map((row) => row.map((cell) => {
    if (typeof cell === 'number') return String(cell);
    const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(',')).join('\r\n');

  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'stock-balance-page.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StockBalanceReport({ locationId, warehouse }: { locationId: string; warehouse: string }) {
  const { isAdmin, hasSubPageAccess } = usePermissions();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StockStatus>('all');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ request: string; data?: ProductListResponse; error?: string }>();
  const request = JSON.stringify([search, status, page, revision]);

  useEffect(() => {
    let cancelled = false;
    productService.getProducts({
      search,
      stockStatus: status === 'all' ? undefined : status,
      locationId: locationId || undefined,
      sortBy: 'sku',
      stockValuation: 'current',
      sortOrder: 'asc',
      page,
      limit: PAGE_SIZE,
    }).then((data) => {
      if (cancelled) return;
      if (page > 1 && data.pagination.pages < page) {
        setPage(Math.max(1, data.pagination.pages));
        return;
      }
      setResult({ request, data });
    }).catch((error: unknown) => {
      if (!cancelled) setResult({ request, error: error instanceof Error ? error.message : 'Could not load stock balance.' });
    });
    return () => { cancelled = true; };
  }, [locationId, page, request, search, status]);

  const loading = result?.request !== request;
  const response = loading ? undefined : result.data;
  const error = loading ? undefined : result.error;
  const products = response?.data || [];
  const pagination = response?.pagination;
  const canOpenItems = isAdmin || hasSubPageAccess('warehouse', 'products');
  const canOpenLedger = isAdmin || hasSubPageAccess('warehouse', 'stock-movement');

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(query.trim());
          }}
        >
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Search items
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, SKU or barcode" className="h-9 rounded-lg border border-slate-300 px-3 font-normal" />
          </label>
          <label className="grid gap-1.5 text-sm font-medium text-slate-700">
            Stock status
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value as StockStatus); setPage(1); }}
              className="h-9 rounded-lg border border-slate-300 bg-white px-2 font-normal"
            >
              <option value="all">All balances</option>
              <option value="in">Positive on-hand</option>
              <option value="out">Zero on-hand</option>
            </select>
          </label>
          <button type="submit" className="h-9 rounded-lg bg-[#014582] px-4 text-sm font-medium text-white hover:bg-blue-900">Search</button>
        </form>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setRevision((value) => value + 1)} disabled={loading} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-50">
            <RefreshCw className="size-4" aria-hidden /> Refresh
          </button>
          <button type="button" onClick={() => exportPage(products, warehouse)} disabled={!products.length} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-50">
            <ArrowDownToLine className="size-4" aria-hidden /> Export page
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-busy={loading}>
        {loading || error || !products.length ? (
          <p role={error ? 'alert' : 'status'} className={`p-8 text-center text-sm ${error ? 'text-red-700' : 'text-slate-600'}`}>
            {loading ? 'Loading stock balances…' : error || 'No items match these filters.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[810px] text-sm">
              <caption className="sr-only">Current stock in {warehouse}</caption>
              <thead className="bg-slate-50 text-left text-xs font-medium text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3">Item</th>
                  <th scope="col" className="px-4 py-3">Item group</th>
                  <th scope="col" className="px-4 py-3">Base unit</th>
                  {['On hand', 'Reserved', 'Available', 'Unit cost', 'Stock value'].map((label) => (
                    <th scope="col" key={label} className="whitespace-nowrap px-4 py-3 text-right">{label}</th>
                  ))}
                  {canOpenLedger && <th scope="col" className="px-4 py-3">History</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => {
                  const id = product.id || product._id;
                  const { onHand, reserved, available, unitCost, value, currency } = balanceOf(product);
                  return (
                    <tr key={id || product.sku} className="hover:bg-slate-50">
                      <th scope="row" className="px-4 py-3 text-left font-medium text-slate-900">
                        {id && canOpenItems ? <Link href={`/warehouse/products/${encodeURIComponent(id)}`} className="text-[#014582] hover:underline">{product.name}</Link> : product.name}
                        <span className="mt-0.5 block text-xs font-normal text-slate-500">{product.sku}</span>
                      </th>
                      <td className="px-4 py-3 text-slate-600">{product.categoryName || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{product.stockUnitName || '—'}</td>
                      {[onHand, reserved, available].map((amount, index) => (
                        <td key={index} className="px-4 py-3 text-right tabular-nums">{quantity.format(amount)}</td>
                      ))}
                      <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{currency} {quantity.format(unitCost)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums">{currency} {quantity.format(value)}</td>
                      {canOpenLedger && <td className="px-4 py-3">{id && <Link href={`/warehouse/stock-ledger?productId=${encodeURIComponent(id)}`} className="text-[#014582] hover:underline" aria-label={`Stock ledger for ${product.name}`}>Ledger</Link>}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {pagination && pagination.total > 0 && (
          <nav aria-label="Stock Balance pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-sm">
            <span className="text-slate-600">
              {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + products.length} of {pagination.total} items
            </span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Previous page" disabled={!pagination.hasPrev} onClick={() => setPage(page - 1)} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"><ChevronLeft className="size-4" aria-hidden /></button>
              <span className="tabular-nums">{page} / {pagination.pages}</span>
              <button type="button" aria-label="Next page" disabled={!pagination.hasNext} onClick={() => setPage(page + 1)} className="rounded-lg border border-slate-200 p-2 disabled:opacity-40"><ChevronRight className="size-4" aria-hidden /></button>
            </div>
          </nav>
        )}
      </div>
    </>
  );
}

export default function StockSummaryReportPage() {
  const { activeCompanyId, isAllCompanies } = useCompany();
  const { selectedLocationId, selectedLocation, locationIdForApi, isAllLocations, loading } = useLocation();
  const { isAdmin, hasSubPageAccess, loading: loadingPermissions } = usePermissions();
  const canView = isAdmin || hasSubPageAccess('warehouse', 'stock-summary');
  const warehouse = isAllLocations ? 'All warehouses' : selectedLocation?.name || '';
  const canLoad = canView && !loading && !isAllCompanies && !!selectedLocationId && (isAdmin || !!locationIdForApi);

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <header className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">Stock Balance</h1>
        <p className="mt-1 text-sm text-slate-600">
          On-hand, reserved and available qty with stock value at valuation rate
          {warehouse ? ` · ${warehouse}` : ''}.
        </p>
      </header>
      {loading || loadingPermissions ? (
        <p role="status" className="text-sm text-slate-600">Loading report access…</p>
      ) : canLoad ? (
        <StockBalanceReport key={`${activeCompanyId}:${selectedLocationId}`} locationId={locationIdForApi} warehouse={warehouse} />
      ) : (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {!canView ? 'You don’t have access to this report.' : isAllCompanies ? 'Select one company to view its stock balance.' : 'Select a warehouse to view its stock balance.'}
        </p>
      )}
    </div>
  );
}

export { StockSummaryReportPage };

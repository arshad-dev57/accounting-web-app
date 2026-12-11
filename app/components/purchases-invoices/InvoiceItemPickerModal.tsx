'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Search,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';

export interface InvoicePickerProduct {
  id: string;
  name: string;
  sku?: string;
  barcodeNumber?: string;
  categoryName?: string;
  category?: { name?: string } | null;
  currentStock?: number;
  availableStock?: number;
  costPrice?: number;
  averageCost?: number;
  landingCost?: number;
  taxRate?: number;
  stockUnitName?: string;
  purchaseUnitName?: string;
  supplierId?: string | null;
}

interface InvoiceItemPickerModalProps {
  open: boolean;
  onClose: () => void;
  /** Called once with every product ticked by the user */
  onConfirm: (products: InvoicePickerProduct[]) => void;
  /** Products already on the invoice (shown as "Added", not selectable) */
  excludeProductIds?: string[];
  /** Optional: show only this supplier's products first (toggle in UI) */
  supplierId?: string | null;
}

const PAGE_SIZE = 12;

export default function InvoiceItemPickerModal({
  open,
  onClose,
  onConfirm,
  excludeProductIds = [],
  supplierId,
}: InvoiceItemPickerModalProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<InvoicePickerProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [onlySupplier, setOnlySupplier] = useState(false);
  const [selected, setSelected] = useState<Map<string, InvoicePickerProduct>>(new Map());

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
    setSelected(new Map());
    setOnlySupplier(false);
  }, [open]);

  const fetchProducts = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        scope: 'company',
      });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (onlySupplier && supplierId) params.set('supplierId', supplierId);

      const res = await apiClient.get(`/api/warehouse/products?${params.toString()}`);
      const body = res.data;
      const rows: InvoicePickerProduct[] = Array.isArray(body)
        ? body
        : Array.isArray(body?.data)
          ? body.data
          : Array.isArray(body?.data?.data)
            ? body.data.data
            : [];
      const pagination = body?.pagination || body?.data?.pagination;
      setProducts(rows);
      setTotal(pagination?.total ?? rows.length);
      setPages(pagination?.pages || pagination?.totalPages || 1);
    } catch (err) {
      console.error('Invoice item picker fetch failed', err);
      setProducts([]);
      setTotal(0);
      setPages(1);
    } finally {
      setLoading(false);
    }
  }, [open, page, debouncedSearch, onlySupplier, supplierId]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const excluded = useMemo(() => new Set(excludeProductIds), [excludeProductIds]);

  const toggle = (product: InvoicePickerProduct) => {
    if (excluded.has(product.id)) return;
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(product.id)) next.delete(product.id);
      else next.set(product.id, product);
      return next;
    });
  };

  const selectableOnPage = products.filter((p) => !excluded.has(p.id));
  const allOnPageSelected =
    selectableOnPage.length > 0 && selectableOnPage.every((p) => selected.has(p.id));

  const togglePage = () => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected) selectableOnPage.forEach((p) => next.delete(p.id));
      else selectableOnPage.forEach((p) => next.set(p.id, p));
      return next;
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-start justify-between px-4 md:px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <Package className="w-5 h-5 text-[#014582]" />
              Add items to invoice
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              Tick one or more products. Your selection is kept while you search and change pages.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="px-4 md:px-6 py-3 border-b border-gray-100 flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search by name, SKU, or barcode…"
              className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#014582]"
            />
          </div>
          {supplierId ? (
            <label className="inline-flex items-center gap-2 text-xs font-medium text-gray-700 whitespace-nowrap">
              <input
                type="checkbox"
                className="rounded border-gray-300"
                checked={onlySupplier}
                onChange={(e) => {
                  setOnlySupplier(e.target.checked);
                  setPage(1);
                }}
              />
              Only this supplier&apos;s products
            </label>
          ) : null}
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="w-7 h-7 mx-auto animate-spin text-[#014582]" />
              <p className="text-sm text-gray-500 mt-2">Loading products…</p>
            </div>
          ) : products.length === 0 ? (
            <div className="py-16 text-center text-gray-400">
              <Package className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              <p className="text-sm font-medium text-gray-500">No products found</p>
              <p className="text-xs mt-1">Try a different search</p>
            </div>
          ) : (
            <table className="w-full text-xs md:text-sm">
              <thead className="sticky top-0 bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="w-10 px-4 py-2.5">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300"
                      checked={allOnPageSelected}
                      onChange={togglePage}
                      disabled={selectableOnPage.length === 0}
                      title="Select all on this page"
                    />
                  </th>
                  <th className="text-left px-2 py-2.5 font-semibold text-gray-500 uppercase text-[10px]">
                    Product
                  </th>
                  <th className="text-left px-2 py-2.5 font-semibold text-gray-500 uppercase text-[10px] hidden sm:table-cell">
                    SKU
                  </th>
                  <th className="text-left px-2 py-2.5 font-semibold text-gray-500 uppercase text-[10px] hidden md:table-cell">
                    Category
                  </th>
                  <th className="text-right px-2 py-2.5 font-semibold text-gray-500 uppercase text-[10px]">
                    In stock
                  </th>
                  <th className="text-right px-2 py-2.5 font-semibold text-gray-500 uppercase text-[10px]">
                    Cost
                  </th>
                  <th className="text-right px-4 py-2.5 font-semibold text-gray-500 uppercase text-[10px] hidden sm:table-cell">
                    Tax
                  </th>
                </tr>
              </thead>
              <tbody>
                {products.map((prod) => {
                  const isExcluded = excluded.has(prod.id);
                  const isSelected = selected.has(prod.id);
                  const stock = Number(prod.availableStock ?? prod.currentStock ?? 0);
                  const cost = Number(prod.costPrice ?? prod.averageCost ?? prod.landingCost ?? 0);
                  return (
                    <tr
                      key={prod.id}
                      onClick={() => toggle(prod)}
                      className={`border-b border-gray-50 transition-colors ${
                        isExcluded
                          ? 'opacity-50 cursor-not-allowed bg-gray-50'
                          : isSelected
                            ? 'bg-[#014582]/10 cursor-pointer'
                            : 'cursor-pointer hover:bg-[#014582]/5'
                      }`}
                    >
                      <td className="px-4 py-2.5">
                        {isExcluded ? (
                          <Check className="w-4 h-4 text-green-600" />
                        ) : (
                          <input
                            type="checkbox"
                            className="rounded border-gray-300"
                            checked={isSelected}
                            onChange={() => toggle(prod)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <p className="font-semibold text-gray-800">{prod.name}</p>
                        {isExcluded ? (
                          <p className="text-[10px] font-semibold text-green-700">Already added</p>
                        ) : prod.barcodeNumber ? (
                          <p className="text-[10px] font-mono text-gray-400">{prod.barcodeNumber}</p>
                        ) : null}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-gray-500 hidden sm:table-cell">
                        {prod.sku || '—'}
                      </td>
                      <td className="px-2 py-2.5 text-gray-600 hidden md:table-cell">
                        {prod.categoryName || prod.category?.name || '—'}
                      </td>
                      <td
                        className={`px-2 py-2.5 text-right font-semibold ${
                          stock <= 0 ? 'text-red-600' : 'text-gray-800'
                        }`}
                      >
                        {stock} {prod.stockUnitName || 'Pcs'}
                      </td>
                      <td className="px-2 py-2.5 text-right text-gray-700">
                        {cost.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right text-gray-600 hidden sm:table-cell">
                        {Number(prod.taxRate || 0)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="border-t border-gray-100 px-4 md:px-6 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-gray-50">
          <div className="flex items-center gap-3">
            <p className="text-[10px] md:text-xs text-gray-500">
              Page {page} of {Math.max(pages, 1)} · {total} products
            </p>
            <div className="flex gap-1">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= pages || loading}
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                className="p-1.5 border border-gray-200 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 justify-end">
            <span className="text-xs text-gray-500">{selected.size} selected</span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs md:text-sm font-semibold text-gray-600 hover:bg-gray-200 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={() => {
                onConfirm(Array.from(selected.values()));
                onClose();
              }}
              className="px-4 py-2 text-xs md:text-sm font-semibold bg-[#014582] text-white rounded-lg hover:bg-[#01366a] disabled:opacity-50"
            >
              Add {selected.size > 0 ? selected.size : ''} item{selected.size === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

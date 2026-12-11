'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Loader2,
  MapPin,
  Package,
  Search,
  X,
} from 'lucide-react';
import { purchaseInvoiceService, type GRNSource, type POSource } from '../../api/purchaseinvoice/route';
import {
  sourceAmount,
  sourceDateValue,
  sourceDocNumber,
  sourceItemCount,
  type InvoiceSource,
} from './invoice-shared';

interface InvoiceSourcePickerModalProps {
  open: boolean;
  sourceType: 'grn' | 'po';
  /** Ids already added to the invoice */
  selectedIds: string[];
  /** Once a document is chosen only that supplier's documents can be added */
  lockedSupplierId?: string | null;
  onToggle: (source: InvoiceSource) => void;
  onClose: () => void;
  formatCurrency: (amount: number) => string;
  formatDate: (date: string) => string;
}

const PAGE_SIZE = 8;

export default function InvoiceSourcePickerModal({
  open,
  sourceType,
  selectedIds,
  lockedSupplierId,
  onToggle,
  onClose,
  formatCurrency,
  formatDate,
}: InvoiceSourcePickerModalProps) {
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<InvoiceSource[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);

  const isGrn = sourceType === 'grn';

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  }, [open, sourceType]);

  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const res = await purchaseInvoiceService.searchAvailableSourcePage(sourceType, {
        search: debouncedSearch,
        page,
        limit: PAGE_SIZE,
      });
      setRows(res.data);
      setTotal(res.pagination.total);
      setPages(res.pagination.pages || 1);
    } finally {
      setLoading(false);
    }
  }, [open, sourceType, debouncedSearch, page]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 md:p-4">
      <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden shadow-2xl flex flex-col">
        <div className="flex items-start justify-between px-4 md:px-6 py-4 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              {isGrn ? (
                <Package className="w-5 h-5 text-emerald-600" />
              ) : (
                <ClipboardList className="w-5 h-5 text-blue-600" />
              )}
              {isGrn ? 'Select goods receiving notes' : 'Select purchase orders'}
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              {isGrn
                ? 'Search by GRN number, PO number or supplier. You can pick several GRNs from the same supplier.'
                : 'Search by PO number or supplier. You can pick several POs from the same supplier.'}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
            <X className="w-4 h-4 text-gray-500" />
          </button>
        </div>

        <div className="px-4 md:px-6 py-3 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              autoFocus
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={isGrn ? 'Search GRN #, PO #, supplier…' : 'Search PO #, supplier…'}
              className="w-full pl-9 pr-3 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-[#014582]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="w-7 h-7 mx-auto animate-spin text-[#014582]" />
              <p className="text-sm text-gray-500 mt-2">Loading…</p>
            </div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center text-gray-400">
              {isGrn ? (
                <Package className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              ) : (
                <ClipboardList className="w-10 h-10 mx-auto mb-2 text-gray-300" />
              )}
              <p className="text-sm font-medium text-gray-500">
                {isGrn ? 'No GRNs available for invoicing' : 'No purchase orders available for invoicing'}
              </p>
              <p className="text-xs mt-1">Try a different search</p>
            </div>
          ) : (
            <ul className="divide-y divide-gray-50">
              {rows.map((source) => {
                const checked = selectedIds.includes(source.id);
                const otherSupplier =
                  Boolean(lockedSupplierId) && source.supplierId !== lockedSupplierId && !checked;
                const dateValue = sourceDateValue(source, sourceType);
                const itemCount = sourceItemCount(source);
                const po = source as POSource;
                const grn = source as GRNSource;
                return (
                  <li
                    key={source.id}
                    onClick={() => {
                      if (!otherSupplier) onToggle(source);
                    }}
                    className={`px-4 md:px-6 py-3 transition-colors ${
                      otherSupplier
                        ? 'opacity-45 cursor-not-allowed'
                        : checked
                          ? 'bg-[#014582]/10 cursor-pointer'
                          : 'hover:bg-[#014582]/5 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${
                          checked ? 'bg-[#014582] border-[#014582] text-white' : 'border-gray-300 bg-white'
                        }`}
                      >
                        {checked ? <Check className="w-3.5 h-3.5" /> : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900 text-sm truncate">
                              {sourceDocNumber(source, sourceType)}
                              {isGrn && grn.purchaseOrderNumber ? (
                                <span className="ml-2 text-[11px] font-normal text-gray-500">
                                  PO {grn.purchaseOrderNumber}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-gray-600 flex items-center gap-1 mt-0.5">
                              <Building2 className="w-3 h-3 text-gray-400" />
                              <span className="truncate">{source.supplierName || 'Unknown supplier'}</span>
                            </p>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="font-bold text-[#014582] text-sm">{formatCurrency(sourceAmount(source))}</p>
                            <p className="text-[10px] text-gray-400">{source.status}</p>
                          </div>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-gray-500">
                          {dateValue ? (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" /> {formatDate(dateValue)}
                            </span>
                          ) : null}
                          {source.locationName ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> {source.locationName}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1">
                            <Package className="w-3 h-3" /> {itemCount} item{itemCount === 1 ? '' : 's'}
                          </span>
                          {!isGrn && po.expectedDeliveryDate ? (
                            <span>Due {formatDate(po.expectedDeliveryDate)}</span>
                          ) : null}
                        </div>
                        {otherSupplier ? (
                          <p className="mt-1 text-[11px] font-semibold text-orange-600">
                            Different supplier from the documents already added
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t border-gray-100 px-4 md:px-6 py-3 flex items-center justify-between gap-3 bg-gray-50">
          <p className="text-[10px] md:text-xs text-gray-500">
            Page {page} of {Math.max(pages, 1)} · {total} document{total === 1 ? '' : 's'}
            {selectedIds.length ? ` · ${selectedIds.length} selected` : ''}
          </p>
          <div className="flex items-center gap-2">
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
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a]"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

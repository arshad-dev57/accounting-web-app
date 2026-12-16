'use client';

export const dynamic = 'force-dynamic';

/**
 * Stock Ledger — query-report style:
 * Filters (From/To, Item, Warehouse, Voucher #) → Run →
 * Date | Item | Item Name | Warehouse | Voucher Type | Voucher # |
 * In Qty | Out Qty | Balance Qty | Valuation Rate | Balance Value
 */

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BookOpen,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { stockService, type StockMovement } from '../../api/stock/routes';
import { productService, type Product } from '../../api/product/route';
import { useLocation } from '@/lib/location-context';
import { useCompanyOptional } from '@/lib/company-context';
import { effectiveLocationId } from '@/lib/location-service';
import { loadPdfBranding, type PdfBranding } from '@/lib/pdf-branding';
import {
  StockLedgerReport,
  type StockLedgerLine,
  type StockLedgerReportData,
} from '@/components/warehouse/StockLedgerReport';
import { ReportPagination } from '@/components/warehouse/ReportPagination';
import { DEFAULT_PRODUCT_PAGE_SIZE } from '@/lib/product-pagination';
import {
  movementDirection,
  movementDocumentHref,
  movementParticulars,
  movementQty,
  movementTypeLabel,
  productIdOf,
} from '@/lib/stock-ledger-helpers';

type ExportKind = 'print' | 'pdf' | null;

function pid(p: { id?: string; _id?: string } | null | undefined) {
  return p?.id || p?._id || '';
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function monthAgoIso() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 10);
}

function dateTimeLabel(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function periodText(from: string, to: string) {
  if (!from && !to) return 'All dates';
  if (from && to) return `${dateTimeLabel(from).slice(0, 12)} – ${dateTimeLabel(to).slice(0, 12)}`;
  if (from) return `From ${from}`;
  return `Until ${to}`;
}

function fmtQty(n: number) {
  return Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function fmtMoney(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function warehouseName(
  locationId: string | undefined,
  locations: Array<{ id: string; name: string }>,
  fallback: string
) {
  if (!locationId) return fallback;
  return locations.find((l) => l.id === locationId)?.name || fallback;
}

function toLedgerLines(
  movements: StockMovement[],
  locations: Array<{ id: string; name: string }>,
  locationFallback: string
): {
  lines: StockLedgerLine[];
  openingBalance: number | null;
  closingBalance: number | null;
  totalIn: number;
  totalOut: number;
} {
  let totalIn = 0;
  let totalOut = 0;

  const chronological = [...movements].sort((a, b) => {
    const ta = new Date(a.movementDate || a.createdAt || 0).getTime();
    const tb = new Date(b.movementDate || b.createdAt || 0).getTime();
    if (ta !== tb) return ta - tb;
    return String(a.id || a._id || '').localeCompare(String(b.id || b._id || ''));
  });

  // Running balance per product+warehouse when multiple items are shown
  const running = new Map<string, number>();
  let openingBalance: number | null = null;
  let closingBalance: number | null = null;
  const productIds = new Set(chronological.map((m) => productIdOf(m) || m.productId).filter(Boolean));
  const singleProduct = productIds.size === 1;

  if (singleProduct && chronological.length) {
    openingBalance = Number(chronological[0].previousStock ?? 0);
  }

  const lines: StockLedgerLine[] = chronological.map((m) => {
    const dir = movementDirection(m);
    const qty = movementQty(m);
    if (dir === 'in') totalIn += qty;
    else totalOut += qty;

    const pKey = `${productIdOf(m) || m.productId}|${m.locationId || ''}`;
    let balance: number | null = null;
    if (m.newStock != null && !Number.isNaN(Number(m.newStock))) {
      balance = Number(m.newStock);
      running.set(pKey, balance);
    } else {
      const prev = running.has(pKey)
        ? running.get(pKey)!
        : Number(m.previousStock ?? 0);
      balance = dir === 'in' ? prev + qty : prev - qty;
      running.set(pKey, balance);
    }
    closingBalance = balance;

    const unitCost = m.unitCost != null ? Number(m.unitCost) : undefined;
    const stockValue =
      balance != null && unitCost != null ? balance * unitCost : m.totalValue != null ? Number(m.totalValue) : null;
    const valueChange =
      unitCost != null ? (dir === 'in' ? qty : -qty) * unitCost : m.totalValue != null ? Number(m.totalValue) : null;

    return {
      date: m.movementDate || m.createdAt || '',
      productId: productIdOf(m) || m.productId,
      productName: m.productName || m.product?.name || '—',
      sku: m.product?.sku,
      warehouse: warehouseName(m.locationId, locations, locationFallback),
      reference: m.reference || undefined,
      particulars: movementParticulars(m),
      voucherType: movementTypeLabel(m),
      documentHref: movementDocumentHref(m) || undefined,
      partyName: m.supplierName || m.customerName || undefined,
      type: dir === 'in' ? 'stock_in' : 'stock_out',
      qtyIn: dir === 'in' ? qty : 0,
      qtyOut: dir === 'out' ? qty : 0,
      balance,
      uom: m.uom,
      unitCost,
      stockValue,
      valueChange,
    };
  });

  return { lines, openingBalance, closingBalance, totalIn, totalOut };
}

function StockLedgerPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlProductId = searchParams.get('productId') || '';
  const urlVoucher = searchParams.get('voucher') || '';

  const {
    locations,
    selectedLocation,
    locationIdForApi,
    isAllLocations,
  } = useLocation();
  const companyCtx = useCompanyOptional();
  const activeCompanyName = companyCtx?.activeCompany?.name?.trim() || '';
  const reportRef = useRef<HTMLDivElement>(null);

  // Applied filters (after Run)
  const [fromDate, setFromDate] = useState(monthAgoIso);
  const [toDate, setToDate] = useState(todayIso);
  const [voucherNo, setVoucherNo] = useState(urlVoucher);
  const [warehouseFilter, setWarehouseFilter] = useState('');

  // Draft filters (before Run)
  const [draftFrom, setDraftFrom] = useState(monthAgoIso);
  const [draftTo, setDraftTo] = useState(todayIso);
  const [draftVoucher, setDraftVoucher] = useState(urlVoucher);
  const [draftWarehouse, setDraftWarehouse] = useState('');

  const [productQuery, setProductQuery] = useState('');
  const [productOpen, setProductOpen] = useState(false);
  const [productResults, setProductResults] = useState<Product[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [hydratingProduct, setHydratingProduct] = useState(Boolean(urlProductId));

  const [loading, setLoading] = useState(true);
  const [hasRun, setHasRun] = useState(true);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [productMeta, setProductMeta] = useState<{
    id: string;
    name: string;
    sku?: string;
    stockUnitName?: string;
  } | null>(null);
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);
  const [runKey, setRunKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PRODUCT_PAGE_SIZE);

  const locationLabel = isAllLocations
    ? warehouseFilter
      ? locations.find((l) => l.id === warehouseFilter)?.name || 'Selected warehouse'
      : 'All Warehouses'
    : selectedLocation?.name || 'Selected warehouse';

  const syncProductUrl = useCallback(
    (productId: string | null) => {
      const params = new URLSearchParams(searchParams.toString());
      if (productId) params.set('productId', productId);
      else params.delete('productId');
      const qs = params.toString();
      router.replace(qs ? `/warehouse/stock-ledger?${qs}` : '/warehouse/stock-ledger', {
        scroll: false,
      });
    },
    [router, searchParams]
  );

  const selectProduct = useCallback(
    (p: Product) => {
      setSelectedProduct(p);
      setProductQuery('');
      setProductOpen(false);
      syncProductUrl(pid(p));
    },
    [syncProductUrl]
  );

  const clearProduct = useCallback(() => {
    setSelectedProduct(null);
    setProductMeta(null);
    setProductQuery('');
    setProductResults([]);
    setProductOpen(false);
    syncProductUrl(null);
  }, [syncProductUrl]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      if (!urlProductId) {
        setHydratingProduct(false);
        return;
      }
      if (pid(selectedProduct) === urlProductId) {
        setHydratingProduct(false);
        return;
      }
      setHydratingProduct(true);
      try {
        const p = await productService.getProductById(urlProductId);
        if (!cancelled) setSelectedProduct(p);
      } catch {
        if (!cancelled) {
          toast.error('Item not found');
          setSelectedProduct(null);
          syncProductUrl(null);
        }
      } finally {
        if (!cancelled) setHydratingProduct(false);
      }
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlProductId]);

  const searchProducts = useCallback(
    async (value: string) => {
      setProductQuery(value);
      if (value.trim().length < 2) {
        setProductResults([]);
        setProductOpen(false);
        return;
      }
      setProductSearching(true);
      setProductOpen(true);
      try {
        const loc =
          effectiveLocationId(draftWarehouse || locationIdForApi) || undefined;
        const result = await productService.getProducts({
          search: value.trim(),
          limit: 12,
          locationId: loc,
          scope: 'company',
        });
        setProductResults(Array.isArray(result.data) ? result.data : []);
      } catch {
        setProductResults([]);
      } finally {
        setProductSearching(false);
      }
    },
    [draftWarehouse, locationIdForApi]
  );

  const runReport = useCallback(() => {
    setFromDate(draftFrom);
    setToDate(draftTo);
    setVoucherNo(draftVoucher.trim());
    setWarehouseFilter(draftWarehouse);
    setHasRun(true);
    setRunKey((k) => k + 1);
  }, [draftFrom, draftTo, draftVoucher, draftWarehouse]);

  const loadLedger = useCallback(async () => {
    if (!hasRun) return;
    setLoading(true);
    try {
      const productId = pid(selectedProduct) || urlProductId;
      const loc =
        warehouseFilter ||
        locationIdForApi ||
        undefined;

      let rows: StockMovement[] = [];

      if (productId) {
        const res = await stockService.getProductHistory(productId, {
          page: 1,
          limit: 500,
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
          locationId: loc,
          order: 'asc',
        });
        rows = res.data || [];
        setProductMeta(
          res.product || {
            id: productId,
            name: selectedProduct?.name || '',
            sku: selectedProduct?.sku,
            stockUnitName:
              selectedProduct?.stockUnitName || selectedProduct?.stockUnit,
          }
        );
      } else {
        const res = await stockService.getMovements({
          page: 1,
          limit: 500,
          locationId: loc,
          startDate: fromDate || undefined,
          endDate: toDate || undefined,
          order: 'asc',
          search: voucherNo || undefined,
        });
        rows = res.data || [];
        setProductMeta(null);
      }

      if (voucherNo && productId) {
        const q = voucherNo.toLowerCase();
        rows = rows.filter((m) => (m.reference || '').toLowerCase().includes(q));
      }

      setMovements(rows);
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Failed to load stock ledger');
      setMovements([]);
    } finally {
      setLoading(false);
    }
  }, [
    hasRun,
    selectedProduct,
    urlProductId,
    warehouseFilter,
    locationIdForApi,
    fromDate,
    toDate,
    voucherNo,
    runKey,
  ]);

  useEffect(() => {
    if (hydratingProduct) return;
    void loadLedger();
  }, [loadLedger, hydratingProduct]);

  useEffect(() => {
    void loadPdfBranding()
      .then((loaded) => {
        setBranding({
          ...loaded,
          // Always print the active company — not stale PDF settings ("accounting Firm").
          companyName: activeCompanyName || loaded.companyName,
          showCompanyName: true,
        });
      })
      .catch(() => setBranding(null));
  }, [activeCompanyName]);

  // Default warehouse filter to header location when single warehouse selected
  useEffect(() => {
    if (!isAllLocations && locationIdForApi && !draftWarehouse) {
      setDraftWarehouse(locationIdForApi);
    }
  }, [isAllLocations, locationIdForApi, draftWarehouse]);

  const ledger = useMemo(
    () => toLedgerLines(movements, locations, locationLabel),
    [movements, locations, locationLabel]
  );
  useEffect(() => {
    setPage(1);
  }, [movements]);
  const ledgerPages = Math.max(1, Math.ceil(ledger.lines.length / pageSize) || 1);
  const ledgerPage = Math.min(page, ledgerPages);
  const ledgerPageLines = ledger.lines.slice((ledgerPage - 1) * pageSize, ledgerPage * pageSize);

  const singleProduct = Boolean(productMeta || selectedProduct || urlProductId);

  const reportData: StockLedgerReportData = useMemo(
    () => ({
      productName: productMeta?.name || selectedProduct?.name,
      productSku: productMeta?.sku || selectedProduct?.sku,
      unitName:
        productMeta?.stockUnitName ||
        selectedProduct?.stockUnitName ||
        selectedProduct?.stockUnit,
      locationLabel,
      periodLabel: periodText(fromDate, toDate),
      openingBalance: ledger.openingBalance,
      closingBalance: ledger.closingBalance,
      totalIn: ledger.totalIn,
      totalOut: ledger.totalOut,
      lines: ledger.lines,
    }),
    [productMeta, selectedProduct, locationLabel, fromDate, toDate, ledger]
  );

  const ensureBranding = async (): Promise<PdfBranding | null> => {
    try {
      const loaded = branding || (await loadPdfBranding());
      const next = {
        ...loaded,
        companyName: activeCompanyName || loaded.companyName,
        showCompanyName: true,
      };
      setBranding(next);
      return next;
    } catch {
      return branding;
    }
  };

  const handlePrint = async () => {
    if (!reportRef.current) return;
    setExporting('print');
    try {
      await ensureBranding();
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const win = window.open('', '_blank', 'width=1100,height=800');
      if (!win) {
        toast.error('Pop-up blocked. Allow pop-ups to print.');
        return;
      }
      win.document.open();
      win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>Stock Ledger</title>
<style>
@page { size: A4 landscape; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
</style></head><body>${reportRef.current.outerHTML}</body></html>`);
      win.document.close();
      win.focus();
      setTimeout(() => {
        try {
          win.print();
        } catch {
          /* ignore */
        }
      }, 400);
    } finally {
      setTimeout(() => setExporting(null), 800);
    }
  };

  const handlePdf = async () => {
    setExporting('pdf');
    try {
      const { createBrandedReport } = await import('@/lib/pdf-branding');
      const autoTable = (await import('jspdf-autotable')).default;
      const { doc, margin, startY, accentHex, finalize } = await createBrandedReport({
        reportTitle: 'Stock Ledger',
        orientation: 'landscape',
      });

      let y = startY;
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      if (reportData.productName) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(30, 41, 59);
        doc.setFontSize(11);
        doc.text(
          `${reportData.productName}${reportData.productSku ? ` (${reportData.productSku})` : ''}`,
          margin,
          y
        );
        y += 5;
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Warehouse: ${reportData.locationLabel || '—'}   Period: ${reportData.periodLabel}`,
        margin,
        y
      );
      y += 4;
      doc.setTextColor(30, 41, 59);
      doc.text(
        `In: ${fmtQty(reportData.totalIn)}   Out: ${fmtQty(reportData.totalOut)}${
          singleProduct && reportData.openingBalance != null
            ? `   Opening: ${fmtQty(reportData.openingBalance)}   Closing: ${fmtQty(reportData.closingBalance || 0)}`
            : ''
        }`,
        margin,
        y
      );
      y += 6;

      const head = [
        [
          'Date',
          'Item',
          'Item Name',
          'Warehouse',
          'Voucher Type',
          'Voucher #',
          'In Qty',
          'Out Qty',
          'Balance Qty',
          'Val. Rate',
          'Balance Value',
        ],
      ];
      const body: string[][] = [];
      if (singleProduct && reportData.openingBalance != null) {
        body.push([
          '',
          '',
          'Opening Balance',
          '',
          '',
          '',
          '—',
          '—',
          fmtQty(reportData.openingBalance),
          '—',
          '—',
        ]);
      }
      for (const line of reportData.lines) {
        body.push([
          dateTimeLabel(line.date),
          line.sku || '—',
          line.productName,
          line.warehouse || '—',
          line.voucherType || '—',
          line.reference || '—',
          line.qtyIn ? fmtQty(line.qtyIn) : '—',
          line.qtyOut ? fmtQty(line.qtyOut) : '—',
          line.balance != null ? fmtQty(line.balance) : '—',
          line.unitCost != null ? fmtMoney(line.unitCost) : '—',
          line.stockValue != null ? fmtMoney(line.stockValue) : '—',
        ]);
      }

      autoTable(doc, {
        startY: y,
        head,
        body,
        theme: 'grid',
        headStyles: { fillColor: accentHex, textColor: '#ffffff', fontSize: 7 },
        styles: { fontSize: 6.5, cellPadding: 1.4 },
        columnStyles: {
          6: { halign: 'right' },
          7: { halign: 'right' },
          8: { halign: 'right' },
          9: { halign: 'right' },
          10: { halign: 'right' },
        },
        margin: { left: margin, right: margin },
      });

      finalize({
        filename: `stock_ledger_${(reportData.productSku || 'all').replace(/\s+/g, '_')}_${Date.now()}.pdf`,
      });
    } catch (err: any) {
      toast.error(err?.message || 'PDF export failed');
    } finally {
      setExporting(null);
    }
  };

  const filterItemFromRow = (productId: string) => {
    if (!productId) return;
    syncProductUrl(productId);
    setRunKey((k) => k + 1);
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 pb-12">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
            <BookOpen className="size-6 text-[#014582]" />
            Stock Ledger
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Every stock movement with voucher type, in/out qty, running balance and valuation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/warehouse/reports/stock-summary"
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-[#014582] hover:bg-slate-50"
          >
            View Stock Balance
          </Link>
          <button
            type="button"
            onClick={() => void handlePrint()}
            disabled={!!exporting || loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium disabled:opacity-60"
          >
            {exporting === 'print' ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
            Print
          </button>
          <button
            type="button"
            onClick={() => void handlePdf()}
            disabled={!!exporting || loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#014582] px-3 text-sm font-medium text-white hover:bg-[#01366a] disabled:opacity-60"
          >
            {exporting === 'pdf' ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Export
          </button>
        </div>
      </div>

      {/* Query-report filters */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">From Date</label>
            <input
              type="date"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">To Date</label>
            <input
              type="date"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Warehouse</label>
            <select
              value={draftWarehouse}
              onChange={(e) => setDraftWarehouse(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="">All Warehouses</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          </div>
          <div className="relative xl:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-500">Item</label>
            {selectedProduct ? (
              <div className="flex h-9 items-center gap-2 rounded-lg border border-[#014582]/30 bg-[#014582]/5 px-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {selectedProduct.sku ? `${selectedProduct.sku} — ` : ''}
                    {selectedProduct.name}
                  </p>
                </div>
                <button type="button" onClick={clearProduct} className="text-slate-500 hover:text-slate-800" title="Clear item">
                  <X className="size-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={productQuery}
                  onChange={(e) => void searchProducts(e.target.value)}
                  onFocus={() => productResults.length && setProductOpen(true)}
                  placeholder="Item code / name (optional)"
                  className="h-9 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm"
                />
                {productOpen ? (
                  <div className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {productSearching ? (
                      <div className="flex items-center gap-2 px-3 py-3 text-sm text-slate-500">
                        <Loader2 className="size-4 animate-spin" /> Searching…
                      </div>
                    ) : productResults.length === 0 ? (
                      <div className="px-3 py-3 text-sm text-slate-400">No items found</div>
                    ) : (
                      productResults.map((p) => (
                        <button
                          key={pid(p)}
                          type="button"
                          className="w-full border-b border-slate-50 px-3 py-2 text-left last:border-0 hover:bg-slate-50"
                          onClick={() => selectProduct(p)}
                        >
                          <p className="text-sm font-medium text-slate-800">{p.name}</p>
                          <p className="font-mono text-xs text-slate-400">{p.sku}</p>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">Voucher #</label>
            <input
              value={draftVoucher}
              onChange={(e) => setDraftVoucher(e.target.value)}
              placeholder="GRN / DN / SE…"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runReport}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#014582] px-4 text-sm font-semibold text-white hover:bg-[#01366a]"
          >
            <RefreshCw className="size-4" />
            Run
          </button>
          <button
            type="button"
            onClick={() => void loadLedger()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-medium disabled:opacity-60"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <p className="text-xs text-slate-400">
            Showing: <span className="font-medium text-slate-600">{locationLabel}</span>
            {' · '}
            {periodText(fromDate, toDate)}
          </p>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: 'In Qty', value: fmtQty(ledger.totalIn) },
          { label: 'Out Qty', value: fmtQty(ledger.totalOut) },
          {
            label: singleProduct ? 'Opening Qty' : 'Entries',
            value: singleProduct ? fmtQty(ledger.openingBalance || 0) : String(ledger.lines.length),
          },
          {
            label: singleProduct ? 'Balance Qty' : 'Net Qty',
            value: singleProduct
              ? fmtQty(ledger.closingBalance || 0)
              : fmtQty(ledger.totalIn - ledger.totalOut),
          },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Results table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white" aria-busy={loading}>
        {loading || hydratingProduct ? (
          <div className="flex justify-center py-16">
            <Loader2 className="size-8 animate-spin text-[#014582]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-sm">
              <thead className="bg-slate-50 text-left text-xs font-medium uppercase text-slate-500">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">Date</th>
                  <th className="whitespace-nowrap px-3 py-3">Item</th>
                  <th className="whitespace-nowrap px-3 py-3">Item Name</th>
                  <th className="whitespace-nowrap px-3 py-3">Warehouse</th>
                  <th className="whitespace-nowrap px-3 py-3">Voucher Type</th>
                  <th className="whitespace-nowrap px-3 py-3">Voucher #</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">In Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Out Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Balance Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Valuation Rate</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Balance Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {singleProduct && ledgerPage === 1 && ledger.openingBalance != null ? (
                  <tr className="bg-slate-50/80">
                    <td className="px-3 py-2.5 text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-slate-400">—</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700" colSpan={4}>
                      Opening Balance
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {fmtQty(ledger.openingBalance)}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                  </tr>
                ) : null}
                {ledger.lines.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-12 text-center text-slate-400">
                      No stock ledger entries for these filters. Adjust dates / item / warehouse and click{' '}
                      <strong>Run</strong>.
                    </td>
                  </tr>
                ) : (
                  ledgerPageLines.map((line, idx) => (
                    <tr key={`${line.date}-${line.reference}-${idx}`} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                        {dateTimeLabel(line.date)}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {line.productId ? (
                          <button
                            type="button"
                            onClick={() => filterItemFromRow(line.productId!)}
                            className="font-mono text-xs font-semibold text-[#014582] hover:underline"
                            title="Filter ledger by this item"
                          >
                            {line.sku || line.productId.slice(0, 8)}
                          </button>
                        ) : (
                          <span className="font-mono text-xs text-slate-500">{line.sku || '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        {line.productId ? (
                          <Link
                            href={`/warehouse/products/${encodeURIComponent(line.productId)}`}
                            className="font-medium text-slate-800 hover:text-[#014582] hover:underline"
                          >
                            {line.productName}
                          </Link>
                        ) : (
                          <span className="font-medium text-slate-800">{line.productName}</span>
                        )}
                        {line.partyName ? (
                          <span className="mt-0.5 block text-xs text-slate-400">{line.partyName}</span>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-600">
                        {line.warehouse || '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {line.voucherType || '—'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        {line.documentHref && line.reference ? (
                          <Link
                            href={line.documentHref}
                            className="inline-flex items-center gap-1 font-medium text-[#014582] hover:underline"
                          >
                            {line.reference}
                            <ExternalLink className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-slate-600">{line.reference || '—'}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-emerald-700">
                        {line.qtyIn ? fmtQty(line.qtyIn) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium tabular-nums text-red-600">
                        {line.qtyOut ? fmtQty(line.qtyOut) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {line.balance != null ? fmtQty(line.balance) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {fmtMoney(line.unitCost)}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {fmtMoney(line.stockValue)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && !hydratingProduct && (
        <ReportPagination
          page={ledgerPage}
          pageSize={pageSize}
          total={ledger.lines.length}
          noun="entries"
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}

      <div className="fixed left-[-10000px] top-0" aria-hidden>
        <StockLedgerReport ref={reportRef} data={reportData} branding={branding} />
      </div>
    </div>
  );
}

export default function StockLedgerPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Loader2 className="size-8 animate-spin text-[#014582]" />
        </div>
      }
    >
      <StockLedgerPageInner />
    </Suspense>
  );
}

export { StockLedgerPage };

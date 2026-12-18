'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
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
import { stockService, type StockLedgerMovement, type StockLedgerQuery, type StockLedgerResponse } from '../../api/stock/routes';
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
  movementDocumentHref,
  movementParticulars,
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
    timeZone: 'UTC',
  });
}

function periodText(from: string, to: string) {
  if (!from && !to) return 'All dates';
  if (from && to) return `${from} – ${to}`;
  if (from) return `From ${from}`;
  return `Until ${to}`;
}

function fmtQty(n: number) {
  return Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  });
}

function fmtMoney(n: number | null | undefined, precision = 2) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: precision,
  });
}

function warehouseName(
  locationId: string | undefined,
  locations: Array<{ id: string; name: string }>
) {
  if (!locationId) return 'Unassigned';
  return locations.find((l) => l.id === locationId)?.name || 'Unknown warehouse';
}

function toLedgerLines(
  movements: StockLedgerMovement[],
  locations: Array<{ id: string; name: string }>
): StockLedgerLine[] {
  return movements.map((movement) => ({
    id: movement.id,
    date: movement.movementDate || movement.createdAt || '',
    productId: productIdOf(movement),
    productName: movement.productName,
    sku: movement.sku,
    warehouse: warehouseName(movement.locationId, locations),
    reference: movement.reference || undefined,
    particulars: movementParticulars(movement),
    voucherType: movementTypeLabel(movement),
    documentHref: movement.sourceDocumentMissing ? undefined : movementDocumentHref(movement) || undefined,
    sourceDocumentMissing: movement.sourceDocumentMissing,
    sourceCost: movement.sourceCost,
    costBasis: movement.movementType === 'PRODUCTION_RECEIPT' ? movement.notes?.split('Cost basis: ')[1] : undefined,
    partyName: movement.supplierName || movement.customerName || undefined,
    type: movement.type,
    qtyIn: movement.qtyIn,
    qtyOut: movement.qtyOut,
    balance: movement.balance,
    uom: movement.uom,
    unitCost: movement.transactionRate ?? undefined,
    stockValue: movement.balanceValue,
    valueChange: movement.valueChange,
  }));
}

function StockLedgerPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlProductId = searchParams.get('productId') || '';
  const urlVoucher = searchParams.get('voucher') || '';

  const {
    locations,
    locationIdForApi,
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

  const [costing, setCosting] = useState<StockLedgerQuery['costing']>('posted');
  const [draftCosting, setDraftCosting] = useState<StockLedgerQuery['costing']>('posted');
  const [loaded, setLoaded] = useState<{
    requestKey: string;
    result: StockLedgerResponse | null;
    error: string;
  } | null>(null);
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);
  const [printData, setPrintData] = useState<StockLedgerReportData | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PRODUCT_PAGE_SIZE);
  const appliedLocation = warehouseFilter || locationIdForApi || '';
  const locationLabel = appliedLocation ? warehouseName(appliedLocation, locations) : 'All Warehouses';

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
    },
    []
  );

  const clearProduct = useCallback(() => {
    setSelectedProduct(null);
    setProductQuery('');
    setProductResults([]);
    setProductOpen(false);
    setDraftCosting('posted');
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      if (!urlProductId) {
        setSelectedProduct(null);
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
    if (draftFrom && draftTo && draftFrom > draftTo) {
      toast.error('From Posting Date must be on or before To Posting Date.');
      return;
    }
    setFromDate(draftFrom);
    setToDate(draftTo);
    setVoucherNo(draftVoucher.trim());
    setWarehouseFilter(draftWarehouse);
    setCosting(selectedProduct ? draftCosting : 'posted');
    setPage(1);
    syncProductUrl(pid(selectedProduct) || null);
    setRunKey((key) => key + 1);
  }, [draftFrom, draftTo, draftVoucher, draftWarehouse, selectedProduct, draftCosting, syncProductUrl]);

  const filters: StockLedgerQuery = useMemo(() => ({
    productId: urlProductId,
    locationId: appliedLocation,
    startDate: fromDate,
    endDate: toDate,
    voucher: voucherNo,
    costing: urlProductId ? costing : 'posted',
  }), [urlProductId, appliedLocation, fromDate, toDate, voucherNo, costing]);

  const requestKey = JSON.stringify([filters, page, pageSize, runKey, companyCtx?.activeCompany?.id]);
  const loading = loaded?.requestKey !== requestKey;
  const result = loading ? null : loaded?.result ?? null;
  const error = loading ? '' : loaded?.error ?? '';

  useEffect(() => {
    let active = true;
    stockService.getLedger(filters, { page, limit: pageSize })
      .then((response) => {
        if (!active) return;
        const lastPage = Math.max(1, response.pagination.pages);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setLoaded({ requestKey, result: response, error: '' });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoaded({
          requestKey,
          result: null,
          error: err instanceof Error ? err.message : 'Failed to load stock ledger',
        });
      });
    return () => { active = false; };
  }, [filters, page, pageSize, requestKey]);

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

  const ledger = result?.summary;
  const ledgerPageLines = useMemo(() => toLedgerLines(result?.data || [], locations), [result, locations]);
  const totalEntries = result?.pagination.total ?? 0;
  const singleProduct = Boolean(result?.product);
  const liveFifo = Boolean(ledger?.liveFifo);
  const fifo = liveFifo || filters.costing === 'fifo';

  function buildReport(response: StockLedgerResponse): StockLedgerReportData {
    return {
      productName: response.product?.name,
      productSku: response.product?.sku,
      unitName: response.product?.stockUnitName,
      locationLabel,
      periodLabel: periodText(fromDate, toDate),
      voucher: voucherNo,
      fifo: response.summary.liveFifo || filters.costing === 'fifo',
      ...response.summary,
      lines: toLedgerLines(response.data, locations),
    };
  }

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
    const win = window.open('', '_blank', 'width=1100,height=800');
    if (!win) {
      toast.error('Pop-up blocked. Allow pop-ups to print.');
      return;
    }
    setExporting('print');
    try {
      const [response, printBranding] = await Promise.all([
        stockService.getLedger(filters, { export: 'all' }),
        ensureBranding(),
      ]);
      if (win.closed) return;
      flushSync(() => {
        setBranding(printBranding);
        setPrintData(buildReport(response));
      });
      const report = reportRef.current;
      if (!report) throw new Error('Unable to prepare the print report.');
      const style = win.document.createElement('style');
      style.textContent = '@page { size: A4 landscape; margin: 0; } body { margin: 0; } tr { break-inside: avoid; }';
      win.document.title = 'Stock Ledger';
      win.document.head.append(style);
      win.document.body.replaceChildren(win.document.importNode(report, true));
      win.focus();
      win.print();
    } catch (err) {
      win.close();
      toast.error(err instanceof Error ? err.message : 'Print failed');
    } finally {
      setPrintData(null);
      setExporting(null);
    }
  };

  const handlePdf = async () => {
    setExporting('pdf');
    try {
      const reportData = buildReport(await stockService.getLedger(filters, { export: 'all' }));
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
      if (reportData.openingBalance != null && reportData.closingBalance != null) {
        doc.text(
          `Opening: ${fmtQty(reportData.openingBalance)}   Receipts: ${fmtQty(reportData.totalIn ?? 0)}   Issues: ${fmtQty(reportData.totalOut ?? 0)}   Closing: ${fmtQty(reportData.closingBalance)} ${reportData.unitName || ''}`,
          margin, y
        );
        y += 4;
      }
      if (reportData.inferredOpening) {
        doc.text('Opening quantity includes stock from the earliest saved warehouse balance.', margin, y);
        y += 4;
      }
      if (reportData.reconciliation) {
        doc.text(`Current on-hand: ${fmtQty(reportData.reconciliation.onHand)}   Difference from ledger: ${fmtQty(reportData.reconciliation.difference)} ${reportData.unitName || ''}`, margin, y);
        y += 4;
      }
      if (reportData.voucher) {
        doc.text(`Voucher No. contains: ${reportData.voucher}`, margin, y);
        y += 4;
      }
      if (reportData.fifo) {
        doc.text(`${reportData.liveFifo ? 'Posted FIFO' : 'FIFO costing preview'} | Opening value: ${fmtMoney(reportData.openingValue)} | Closing value: ${fmtMoney(reportData.closingValue)}`, margin, y);
        y += 4;
        if (reportData.incompleteCost) {
          doc.text('Some FIFO values are unavailable because the underlying cost history is incomplete.', margin, y);
          y += 4;
        }
      }
      y += 2;

      const head = [
        [
          'Posting Date (UTC)',
          'Item Code',
          'Item Name',
          'Warehouse',
          'Voucher Type',
          'Voucher No.',
          'Receipt Qty',
          'Issue Qty',
          'Warehouse Balance Qty',
          'Unit Cost',
          'Value Change',
          ...(reportData.fifo ? ['FIFO Balance Value'] : []),
        ],
      ];
      const body: string[][] = [];
      if (reportData.openingBalance != null) {
        body.push([
          '',
          '',
          'Period Opening Balance',
          reportData.locationLabel || '',
          '',
          '',
          '—',
          '—',
          `${fmtQty(reportData.openingBalance)} ${reportData.unitName || ''}`,
          '—',
          '—',
          ...(reportData.fifo ? [fmtMoney(reportData.openingValue)] : []),
        ]);
      }
      for (const line of reportData.lines) {
        body.push([
          dateTimeLabel(line.date),
          line.sku || '—',
          line.productName,
          line.warehouse || '—',
          `${line.voucherType || '—'}${line.sourceDocumentMissing ? ' (source missing)' : ''}`,
          line.reference || '—',
          line.qtyIn ? fmtQty(line.qtyIn) : '—',
          line.qtyOut ? fmtQty(line.qtyOut) : '—',
          line.balance != null ? `${fmtQty(line.balance)} ${line.uom || ''}` : '—',
          line.unitCost != null ? `${fmtMoney(line.unitCost, 4)}${line.sourceCost ? ' (GRN)' : ''}${line.costBasis ? ` (${line.costBasis})` : ''}` : '—',
          fmtMoney(line.valueChange),
          ...(reportData.fifo ? [fmtMoney(line.stockValue)] : []),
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
          11: { halign: 'right' },
        },
        margin: { left: margin, right: margin },
      });

      finalize({
        filename: `stock_ledger_${(reportData.productSku || 'all').replace(/\s+/g, '_')}_${Date.now()}.pdf`,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'PDF export failed');
    } finally {
      setExporting(null);
    }
  };

  const filterItemFromRow = (productId: string) => {
    if (!productId) return;
    setPage(1);
    syncProductUrl(productId);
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
            Posted inventory movements by item and warehouse.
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
            disabled={!!exporting || loading || !result}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium disabled:opacity-60"
          >
            {exporting === 'print' ? <Loader2 className="size-4 animate-spin" /> : <Printer className="size-4" />}
            Print
          </button>
          <button
            type="button"
            onClick={() => void handlePdf()}
            disabled={!!exporting || loading || !result}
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
            <label htmlFor="ledger-from" className="mb-1 block text-xs font-semibold text-slate-500">From Posting Date (UTC)</label>
            <input
              id="ledger-from"
              type="date"
              value={draftFrom}
              onChange={(e) => setDraftFrom(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ledger-to" className="mb-1 block text-xs font-semibold text-slate-500">To Posting Date (UTC)</label>
            <input
              id="ledger-to"
              type="date"
              value={draftTo}
              onChange={(e) => setDraftTo(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ledger-warehouse" className="mb-1 block text-xs font-semibold text-slate-500">Warehouse</label>
            <select
              id="ledger-warehouse"
              value={draftWarehouse}
              onChange={(e) => setDraftWarehouse(e.target.value)}
              className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm"
            >
              <option value="">{locationIdForApi ? `Current warehouse (${warehouseName(locationIdForApi, locations)})` : 'All Warehouses'}</option>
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
            <label htmlFor="ledger-voucher" className="mb-1 block text-xs font-semibold text-slate-500">Voucher No.</label>
            <input
              id="ledger-voucher"
              value={draftVoucher}
              onChange={(e) => setDraftVoucher(e.target.value)}
              placeholder="GRN / DN / SE…"
              className="h-9 w-full rounded-lg border border-slate-300 px-3 text-sm"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="text-xs font-semibold text-slate-600" htmlFor="ledger-costing">Costing</label>
          <select
            id="ledger-costing"
            value={draftCosting}
            onChange={(e) => setDraftCosting(e.target.value === 'fifo' ? 'fifo' : 'posted')}
            className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-sm"
          >
            <option value="posted">{liveFifo ? 'Posted FIFO costs' : 'Recorded and GRN source costs'}</option>
            <option value="fifo" disabled={!selectedProduct || liveFifo}>FIFO costing preview</option>
          </select>
          <button
            type="button"
            onClick={runReport}
            disabled={!!exporting || hydratingProduct}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#014582] px-4 text-sm font-semibold text-white hover:bg-[#01366a]"
          >
            <RefreshCw className="size-4" />
            Run
          </button>
          <button
            type="button"
            onClick={() => setRunKey((key) => key + 1)}
            disabled={loading || !!exporting}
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

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {!loading && ledger ? (
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {(singleProduct ? [
            { label: 'Period Opening Qty', value: `${fmtQty(ledger.openingBalance ?? 0)} ${result?.product?.stockUnitName || ''}` },
            { label: 'Receipt Qty', value: fmtQty(ledger.totalIn ?? 0) },
            { label: 'Issue Qty', value: fmtQty(ledger.totalOut ?? 0) },
            { label: 'Period Closing Qty', value: `${fmtQty(ledger.closingBalance ?? 0)} ${result?.product?.stockUnitName || ''}` },
            ...(fifo ? [
              { label: 'FIFO Opening Value', value: fmtMoney(ledger.openingValue) },
              { label: 'FIFO Closing Value', value: fmtMoney(ledger.closingValue) },
            ] : []),
          ] : [{ label: 'Matching Entries', value: String(totalEntries) }]).map((card) => (
            <div key={card.label} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-900">{card.value}</p>
            </div>
          ))}
        </div>
      ) : null}
      {ledger?.inferredOpening && (
        <p className="text-sm text-slate-600">
          Opening quantity includes stock from the earliest saved warehouse balance.
        </p>
      )}
      {ledger?.reconciliation && (
        <p className={ledger.reconciliation.difference ? 'text-sm text-amber-800' : 'text-sm text-slate-600'}>
          Current on-hand {fmtQty(ledger.reconciliation.onHand)} {result?.product?.stockUnitName}
          {' · '}Difference from ledger {fmtQty(ledger.reconciliation.difference)} {result?.product?.stockUnitName}
        </p>
      )}
      {voucherNo && singleProduct ? (
        <p className="text-xs text-slate-500">Voucher filter applies to rows. Summary figures cover the full period and warehouse scope.</p>
      ) : null}
      {fifo ? (
        <p className="text-sm text-slate-600">
          {liveFifo ? 'Posted FIFO values include linked valuation adjustments.' : 'FIFO preview estimates issue costs and remaining inventory from recorded movements.'}
          {ledger?.incompleteCost ? ' Some values are unavailable because the cost history is incomplete.' : ''}
        </p>
      ) : null}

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
                  <th className="whitespace-nowrap px-3 py-3">Posting Date (UTC)</th>
                  <th className="whitespace-nowrap px-3 py-3">Item Code</th>
                  <th className="whitespace-nowrap px-3 py-3">Item Name</th>
                  <th className="whitespace-nowrap px-3 py-3">Warehouse</th>
                  <th className="whitespace-nowrap px-3 py-3">Voucher Type</th>
                  <th className="whitespace-nowrap px-3 py-3">Voucher No.</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Receipt Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Issue Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Warehouse Balance Qty</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Unit Cost</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Value Change</th>
                  {fifo && <th className="whitespace-nowrap px-3 py-3 text-right">FIFO Balance Value</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {page === 1 && ledger?.openingBalance != null ? (
                  <tr className="bg-slate-50/80">
                    <td className="px-3 py-2.5 text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-slate-400">—</td>
                    <td className="px-3 py-2.5 font-semibold text-slate-700" colSpan={4}>
                      Period Opening Balance · {locationLabel}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      {fmtQty(ledger.openingBalance)} {result?.product?.stockUnitName}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    <td className="px-3 py-2.5 text-right text-slate-400">—</td>
                    {fifo && <td className="px-3 py-2.5 text-right">{fmtMoney(ledger.openingValue)}</td>}
                  </tr>
                ) : null}
                {ledgerPageLines.length === 0 ? (
                  <tr>
                    <td colSpan={fifo ? 12 : 11} className="px-4 py-12 text-center text-slate-400">
                      {error ? 'Stock Ledger unavailable.' : 'No posted movements match these filters.'}
                    </td>
                  </tr>
                ) : (
                  ledgerPageLines.map((line) => (
                    <tr key={line.id} className="hover:bg-slate-50/80">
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
                        {line.sourceDocumentMissing && <span className="ml-2 text-xs text-amber-800">Source document missing</span>}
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
                        {line.balance != null ? `${fmtQty(line.balance)} ${line.uom || ''}` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {fmtMoney(line.unitCost, 4)}
                        {line.costBasis && <span className="block text-xs text-slate-500">{line.costBasis}</span>}
                        {line.sourceCost && <span className="ml-1 text-xs text-slate-500" title="Cost recovered from the confirmed receiving document">GRN</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">
                        {fmtMoney(line.valueChange)}
                      </td>
                      {fifo && <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{fmtMoney(line.stockValue)}</td>}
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
          page={page}
          pageSize={pageSize}
          total={totalEntries}
          noun="entries"
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}

      <div className="fixed left-[-10000px] top-0" aria-hidden>
        {printData && <StockLedgerReport ref={reportRef} data={printData} branding={branding} />}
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

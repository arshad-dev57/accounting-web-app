'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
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
import { effectiveLocationId } from '@/lib/location-service';
import { loadPdfBranding, type PdfBranding } from '@/lib/pdf-branding';
import {
  StockLedgerReport,
  type StockLedgerLine,
  type StockLedgerReportData,
} from '@/components/warehouse/StockLedgerReport';

type MovementTypeFilter = 'all' | 'in' | 'out';
type ExportKind = 'print' | 'pdf' | null;

function pid(p: { id?: string; _id?: string } | null | undefined) {
  return p?.id || p?._id || '';
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function monthStartIso() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function dateLabel(value?: string) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function periodText(from: string, to: string) {
  if (!from && !to) return 'All dates';
  if (from && to) return `${dateLabel(from)} – ${dateLabel(to)}`;
  if (from) return `From ${dateLabel(from)}`;
  return `Until ${dateLabel(to)}`;
}

function fmtQty(n: number) {
  return Number(n || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

function movementParticulars(m: StockMovement) {
  const bits = [
    m.reason,
    m.supplierName ? `Supplier: ${m.supplierName}` : '',
    m.customerName ? `Customer: ${m.customerName}` : '',
    m.notes,
  ].filter(Boolean);
  if (bits.length) return bits.join(' · ');
  return m.type === 'stock_in' ? 'Stock In' : m.type === 'stock_out' ? 'Stock Out' : 'Movement';
}

function toLedgerLines(
  movements: StockMovement[],
  singleProduct: boolean
): { lines: StockLedgerLine[]; openingBalance: number | null; closingBalance: number | null; totalIn: number; totalOut: number } {
  let totalIn = 0;
  let totalOut = 0;
  let openingBalance: number | null = null;
  let closingBalance: number | null = null;

  const chronological = [...movements].sort(
    (a, b) => new Date(a.createdAt || a.movementDate || 0).getTime() - new Date(b.createdAt || b.movementDate || 0).getTime()
  );

  if (singleProduct && chronological.length) {
    openingBalance = Number(chronological[0].previousStock ?? 0);
  }

  const lines: StockLedgerLine[] = chronological.map((m) => {
    const isIn = m.type === 'stock_in';
    const qty = Number(m.quantity || 0);
    if (isIn) totalIn += qty;
    else totalOut += qty;
    closingBalance = Number(m.newStock ?? closingBalance ?? 0);
    return {
      date: m.movementDate || m.createdAt || '',
      productName: m.productName || (m as any).product?.name || '—',
      sku: (m as any).product?.sku,
      reference: m.reference,
      particulars: movementParticulars(m),
      type: m.type,
      qtyIn: isIn ? qty : 0,
      qtyOut: isIn ? 0 : qty,
      balance: singleProduct ? Number(m.newStock ?? 0) : null,
      uom: m.uom,
    };
  });

  return { lines, openingBalance, closingBalance, totalIn, totalOut };
}

export default function StockLedgerPage() {
  const { selectedLocation, locationIdForApi, isAllLocations } = useLocation();
  const reportRef = useRef<HTMLDivElement>(null);

  const [startDate, setStartDate] = useState(monthStartIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [type, setType] = useState<MovementTypeFilter>('all');
  const [search, setSearch] = useState('');
  const [productQuery, setProductQuery] = useState('');
  const [productOpen, setProductOpen] = useState(false);
  const [productResults, setProductResults] = useState<Product[]>([]);
  const [productSearching, setProductSearching] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

  const [loading, setLoading] = useState(true);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [productMeta, setProductMeta] = useState<{
    id: string;
    name: string;
    sku?: string;
    currentStock?: number;
    stockUnitName?: string;
  } | null>(null);
  const [summary, setSummary] = useState<{ totalIn?: number; totalOut?: number; total?: number } | null>(null);
  const [branding, setBranding] = useState<PdfBranding | null>(null);
  const [exporting, setExporting] = useState<ExportKind>(null);

  const locationLabel = isAllLocations
    ? 'All Warehouses'
    : selectedLocation?.name || 'Selected warehouse';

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
        const loc = effectiveLocationId(locationIdForApi) || undefined;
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
    [locationIdForApi]
  );

  const loadLedger = useCallback(async () => {
    setLoading(true);
    try {
      const productId = pid(selectedProduct);
      const loc = locationIdForApi || undefined;

      if (productId) {
        const res = await stockService.getProductHistory(productId, {
          page: 1,
          limit: 500,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          locationId: loc,
          order: 'asc',
        });
        let rows = res.data || [];
        if (type === 'in') rows = rows.filter((m) => m.type === 'stock_in');
        if (type === 'out') rows = rows.filter((m) => m.type === 'stock_out');
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          rows = rows.filter(
            (m) =>
              (m.reference || '').toLowerCase().includes(q) ||
              (m.notes || '').toLowerCase().includes(q) ||
              (m.reason || '').toLowerCase().includes(q) ||
              (m.supplierName || '').toLowerCase().includes(q) ||
              (m.customerName || '').toLowerCase().includes(q)
          );
        }
        setMovements(rows);
        setProductMeta(
          res.product || {
            id: productId,
            name: selectedProduct?.name || '',
            sku: selectedProduct?.sku,
            currentStock: selectedProduct?.currentStock,
            stockUnitName: selectedProduct?.stockUnitName || selectedProduct?.stockUnit,
          }
        );
        const built = toLedgerLines(rows, true);
        setSummary({ totalIn: built.totalIn, totalOut: built.totalOut, total: rows.length });
      } else {
        const res = await stockService.getMovements({
          page: 1,
          limit: 500,
          type,
          search: search.trim() || undefined,
          locationId: loc,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          order: 'asc',
        });
        setMovements(res.data || []);
        setProductMeta(null);
        setSummary(res.summary || null);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || 'Failed to load stock ledger');
      setMovements([]);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, [selectedProduct, locationIdForApi, startDate, endDate, type, search]);

  useEffect(() => {
    void loadLedger();
  }, [loadLedger]);

  useEffect(() => {
    void loadPdfBranding()
      .then(setBranding)
      .catch(() => setBranding(null));
  }, []);

  const ledger = useMemo(
    () => toLedgerLines(movements, Boolean(productMeta || selectedProduct)),
    [movements, productMeta, selectedProduct]
  );

  const reportData: StockLedgerReportData = useMemo(
    () => ({
      productName: productMeta?.name || selectedProduct?.name,
      productSku: productMeta?.sku || selectedProduct?.sku,
      unitName: productMeta?.stockUnitName || selectedProduct?.stockUnitName || selectedProduct?.stockUnit,
      locationLabel,
      periodLabel: periodText(startDate, endDate),
      openingBalance: ledger.openingBalance,
      closingBalance: ledger.closingBalance,
      totalIn: ledger.totalIn,
      totalOut: ledger.totalOut,
      lines: ledger.lines,
    }),
    [productMeta, selectedProduct, locationLabel, startDate, endDate, ledger]
  );

  const ensureBranding = async (): Promise<PdfBranding | null> => {
    if (branding) return branding;
    try {
      const loaded = await loadPdfBranding();
      setBranding(loaded);
      return loaded;
    } catch {
      return null;
    }
  };

  const handlePrint = async () => {
    if (!reportRef.current) return;
    setExporting('print');
    try {
      await ensureBranding();
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const win = window.open('', '_blank', 'width=900,height=1200');
      if (!win) {
        toast.error('Pop-up blocked. Allow pop-ups to print.');
        return;
      }
      const html = reportRef.current.outerHTML;
      win.document.open();
      win.document.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>Stock Ledger</title>
<style>
  @page { size: A4; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  img { max-width: 100%; }
  table { page-break-inside: auto; }
  tr { page-break-inside: avoid; page-break-after: auto; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
</style>
</head>
<body>${html}</body>
</html>`);
      win.document.close();
      win.focus();
      const triggerPrint = () => {
        try {
          win.print();
        } catch {
          /* ignore */
        }
      };
      const imgs = Array.from(win.document.images || []);
      if (imgs.length === 0) {
        setTimeout(triggerPrint, 400);
      } else {
        await Promise.all(
          imgs.map(
            (img) =>
              new Promise<void>((resolve) => {
                if (img.complete) return resolve();
                img.onload = () => resolve();
                img.onerror = () => resolve();
                setTimeout(() => resolve(), 1500);
              })
          )
        );
        setTimeout(triggerPrint, 200);
      }
    } finally {
      setTimeout(() => setExporting(null), 800);
    }
  };

  const handlePdf = async () => {
    setExporting('pdf');
    try {
      const { createBrandedReport } = await import('@/lib/pdf-branding');
      const autoTable = (await import('jspdf-autotable')).default;
      const single = Boolean(reportData.productName);
      const { doc, margin, startY, accentHex, finalize } = await createBrandedReport({
        reportTitle: 'Stock Ledger',
        orientation: single ? 'portrait' : 'landscape',
      });

      let y = startY;
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'bold');
      if (reportData.productName) {
        doc.text(reportData.productName, margin, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        const meta = [
          reportData.productSku ? `SKU ${reportData.productSku}` : '',
          reportData.unitName ? `Unit: ${reportData.unitName}` : '',
          `Warehouse: ${reportData.locationLabel || '—'}`,
        ]
          .filter(Boolean)
          .join('  ·  ');
        if (meta) {
          doc.text(meta, margin, y);
          y += 4;
        }
      } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(`Warehouse: ${reportData.locationLabel || '—'}`, margin, y);
        y += 4;
      }
      doc.text(`Period: ${reportData.periodLabel}`, margin, y);
      y += 5;
      doc.setTextColor(30, 41, 59);
      if (single) {
        doc.text(
          `Opening: ${fmtQty(reportData.openingBalance || 0)}   In: ${fmtQty(reportData.totalIn)}   Out: ${fmtQty(reportData.totalOut)}   Closing: ${fmtQty(reportData.closingBalance || 0)}`,
          margin,
          y
        );
      } else {
        doc.text(
          `Movements: ${reportData.lines.length}   In: ${fmtQty(reportData.totalIn)}   Out: ${fmtQty(reportData.totalOut)}`,
          margin,
          y
        );
      }
      y += 7;

      const head = single
        ? [['Date', 'Reference', 'Particulars', 'In', 'Out', 'Balance']]
        : [['Date', 'Product', 'Reference', 'Particulars', 'In', 'Out']];

      const body: string[][] = [];
      if (single && reportData.openingBalance != null) {
        body.push(['', '', 'Opening Balance', '—', '—', fmtQty(reportData.openingBalance)]);
      }
      for (const line of reportData.lines) {
        if (single) {
          body.push([
            dateLabel(line.date),
            line.reference || '—',
            line.particulars,
            line.qtyIn ? fmtQty(line.qtyIn) : '—',
            line.qtyOut ? fmtQty(line.qtyOut) : '—',
            line.balance != null ? fmtQty(line.balance) : '—',
          ]);
        } else {
          body.push([
            dateLabel(line.date),
            `${line.productName}${line.sku ? ` (${line.sku})` : ''}`,
            line.reference || '—',
            line.particulars,
            line.qtyIn ? fmtQty(line.qtyIn) : '—',
            line.qtyOut ? fmtQty(line.qtyOut) : '—',
          ]);
        }
      }
      if (reportData.lines.length) {
        if (single) {
          body.push([
            '',
            '',
            'Period Totals',
            fmtQty(reportData.totalIn),
            fmtQty(reportData.totalOut),
            reportData.closingBalance != null ? fmtQty(reportData.closingBalance) : '—',
          ]);
        } else {
          body.push([
            '',
            '',
            '',
            'Period Totals',
            fmtQty(reportData.totalIn),
            fmtQty(reportData.totalOut),
          ]);
        }
      }

      autoTable(doc, {
        startY: y,
        head,
        body,
        theme: 'grid',
        headStyles: { fillColor: accentHex, textColor: '#ffffff', fontSize: 7.5 },
        styles: { fontSize: 7, cellPadding: 1.8 },
        columnStyles: single
          ? { 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right' } }
          : { 4: { halign: 'right' }, 5: { halign: 'right' } },
        margin: { left: margin, right: margin },
      });

      const skuPart = reportData.productSku || reportData.productName || 'all';
      finalize({
        filename: `stock_ledger_${String(skuPart).replace(/\s+/g, '_')}_${Date.now()}.pdf`,
      });
    } catch (err: any) {
      toast.error(err?.message || 'PDF export failed');
    } finally {
      setExporting(null);
    }
  };

  const clearProduct = () => {
    setSelectedProduct(null);
    setProductMeta(null);
    setProductQuery('');
    setProductResults([]);
    setProductOpen(false);
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-7 h-7 text-[#014582]" />
            Stock Ledger
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Product-wise stock movements with opening, in, out, and closing balance — print or export PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLedger()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handlePrint()}
            disabled={!!exporting || loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-60"
          >
            {exporting === 'print' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
            Print
          </button>
          <button
            type="button"
            onClick={() => void handlePdf()}
            disabled={!!exporting || loading}
            className="inline-flex items-center gap-2 px-3 py-2 bg-[#014582] text-white rounded-lg text-sm font-medium hover:bg-[#01366a] disabled:opacity-60"
          >
            {exporting === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          <div className="relative xl:col-span-2">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Product</label>
            {selectedProduct ? (
              <div className="flex items-center gap-2 px-3 py-2 border border-[#014582]/30 bg-[#014582]/5 rounded-lg">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 truncate">{selectedProduct.name}</p>
                  <p className="text-xs text-gray-500 font-mono truncate">{selectedProduct.sku}</p>
                </div>
                <button
                  type="button"
                  onClick={clearProduct}
                  className="p-1 rounded hover:bg-white text-gray-500"
                  title="Clear product"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={productQuery}
                  onChange={(e) => void searchProducts(e.target.value)}
                  onFocus={() => productResults.length && setProductOpen(true)}
                  placeholder="Search product / SKU (optional)"
                  className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#014582]/20 focus:border-[#014582]"
                />
                {productOpen ? (
                  <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-56 overflow-auto">
                    {productSearching ? (
                      <div className="px-3 py-3 text-sm text-gray-500 flex items-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Searching…
                      </div>
                    ) : productResults.length === 0 ? (
                      <div className="px-3 py-3 text-sm text-gray-400">No products found</div>
                    ) : (
                      productResults.map((p) => (
                        <button
                          key={pid(p)}
                          type="button"
                          className="w-full text-left px-3 py-2 hover:bg-gray-50 border-b border-gray-50 last:border-0"
                          onClick={() => {
                            setSelectedProduct(p);
                            setProductQuery('');
                            setProductOpen(false);
                          }}
                        >
                          <p className="text-sm font-medium text-gray-800">{p.name}</p>
                          <p className="text-xs text-gray-400 font-mono">{p.sku}</p>
                        </button>
                      ))
                    )}
                  </div>
                ) : null}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">From</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#014582]/20 focus:border-[#014582]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">To</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#014582]/20 focus:border-[#014582]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as MovementTypeFilter)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#014582]/20 focus:border-[#014582]"
            >
              <option value="all">All movements</option>
              <option value="in">Stock In</option>
              <option value="out">Stock Out</option>
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-gray-500 mb-1">Search reference / notes</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Reference, supplier, customer, notes…"
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#014582]/20 focus:border-[#014582]"
              />
            </div>
          </div>
          <p className="text-xs text-gray-400 pb-2">
            Warehouse: <span className="font-medium text-gray-600">{locationLabel}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: selectedProduct ? 'Opening' : 'Movements',
            value: selectedProduct
              ? fmtQty(ledger.openingBalance || 0)
              : String(summary?.total ?? ledger.lines.length),
          },
          { label: 'Stock In', value: fmtQty(ledger.totalIn || summary?.totalIn || 0) },
          { label: 'Stock Out', value: fmtQty(ledger.totalOut || summary?.totalOut || 0) },
          {
            label: selectedProduct ? 'Closing' : 'Net',
            value: selectedProduct
              ? fmtQty(ledger.closingBalance || 0)
              : fmtQty((ledger.totalIn || 0) - (ledger.totalOut || 0)),
          },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-xl border border-gray-100 shadow-sm p-4">
            <p className="text-xs text-gray-400 uppercase tracking-wide">{card.label}</p>
            <p className="text-xl font-bold text-gray-900 mt-1 tabular-nums">{card.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-[#014582]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  {!selectedProduct ? <th className="px-4 py-3">Product</th> : null}
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Particulars</th>
                  <th className="px-4 py-3 text-right">In</th>
                  <th className="px-4 py-3 text-right">Out</th>
                  {selectedProduct ? <th className="px-4 py-3 text-right">Balance</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {selectedProduct && ledger.openingBalance != null ? (
                  <tr className="bg-slate-50/80">
                    <td className="px-4 py-2.5 text-gray-400">—</td>
                    <td className="px-4 py-2.5 text-gray-400">—</td>
                    <td className="px-4 py-2.5 font-semibold text-gray-700">Opening Balance</td>
                    <td className="px-4 py-2.5 text-right text-gray-400">—</td>
                    <td className="px-4 py-2.5 text-right text-gray-400">—</td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums">{fmtQty(ledger.openingBalance)}</td>
                  </tr>
                ) : null}
                {ledger.lines.length === 0 ? (
                  <tr>
                    <td colSpan={selectedProduct ? 6 : 6} className="px-4 py-12 text-center text-gray-400">
                      No stock movements found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  ledger.lines.map((line, idx) => (
                    <tr key={`${line.date}-${line.reference}-${idx}`} className="hover:bg-gray-50/80">
                      <td className="px-4 py-3 whitespace-nowrap text-gray-700">{dateLabel(line.date)}</td>
                      {!selectedProduct ? (
                        <td className="px-4 py-3">
                          <p className="font-medium text-gray-800">{line.productName}</p>
                          {line.sku ? <p className="text-xs text-gray-400 font-mono">{line.sku}</p> : null}
                        </td>
                      ) : null}
                      <td className="px-4 py-3 whitespace-nowrap text-gray-600">{line.reference || '—'}</td>
                      <td className="px-4 py-3 text-gray-600 max-w-xs truncate" title={line.particulars}>
                        {line.particulars}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-emerald-700">
                        {line.qtyIn ? fmtQty(line.qtyIn) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium text-red-600">
                        {line.qtyOut ? fmtQty(line.qtyOut) : '—'}
                      </td>
                      {selectedProduct ? (
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-gray-900">
                          {line.balance != null ? fmtQty(line.balance) : '—'}
                        </td>
                      ) : null}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Off-screen print sheet — same branded layout used for Print */}
      <div className="fixed left-[-10000px] top-0" aria-hidden>
        <StockLedgerReport ref={reportRef} data={reportData} branding={branding} />
      </div>
    </div>
  );
}

export { StockLedgerPage };

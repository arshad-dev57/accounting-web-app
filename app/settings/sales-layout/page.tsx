'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, Loader2, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import type { SalesDocumentKind } from '../../../lib/pdf-sales-document';
import { SALES_PRINT_LAYOUTS, requestSalesPrintLayout, type SalesPrintLayout } from '../../../lib/sales-print-settings';

const documents: { kind: SalesDocumentKind; label: string }[] = [
  { kind: 'order', label: 'Sales Order' },
  { kind: 'delivery', label: 'Delivery Note' },
  { kind: 'invoice', label: 'Sales Tax Invoice' },
  { kind: 'return', label: 'Sales Return' },
];

function sampleDocument(kind: SalesDocumentKind) {
  const date = new Date().toISOString();
  const items = [
    { sku: 'CTN-100', productName: 'Packing cartons', quantity: 12, unitPrice: 500, unit: 'pcs' },
    { sku: 'TPE-48', productName: 'Packing tape', quantity: 5, unitPrice: 100, unit: 'pcs' },
  ].map((item) => {
    const value = item.quantity * item.unitPrice;
    const taxAmount = value * 0.18;
    return { ...item, taxRate: 18, taxAmount, lineTotal: value + taxAmount };
  });
  const common = {
    customerName: 'Sample Customer',
    customer: { code: 'CUST-0254', name: 'Sample Customer', billingAddress: 'Industrial Area, Karachi, Pakistan' },
    shippingAddress: 'Warehouse 2, Karachi, Pakistan', orderNumber: 'SO-001',
    currency: { code: 'PKR', decimalPlaces: 2 }, items, grandTotal: 7670,
  };
  switch (kind) {
    case 'order':
      return { ...common, orderDate: date, orderStatus: 'Confirmed', paymentTerms: 'Net 30 days', expectedDeliveryDate: date };
    case 'delivery':
      return { ...common, deliveryNumber: 'DN-001', deliveryDate: date, deliveryStatus: 'Delivered',
        items: items.map((item) => ({ ...item, deliveredQuantity: item.quantity })) };
    case 'invoice':
      return { ...common, invoiceNumber: 'SI-001', invoiceDate: date, invoiceStatus: 'Posted', paymentTerms: 'Net 30 days' };
    case 'return':
      return { ...common, returnNumber: 'SR-001', returnDate: date, returnStatus: 'Completed',
        returnType: 'Return', returnMethod: 'Credit Note', totalRefund: 1000, reason: 'Damaged packaging',
        items: [{ ...items[0], returnQuantity: 2, refundAmount: 1000, taxRate: 0, taxAmount: 0, condition: 'Damaged' }] };
  }
}

export default function SalesLayoutPage() {
  const [layout, setLayout] = useState<SalesPrintLayout>('sales_tax');
  const [inherited, setInherited] = useState(false);
  const [kind, setKind] = useState<SalesDocumentKind>('invoice');
  const [preview, setPreview] = useState<{ url: string; layout: SalesPrintLayout; kind: SalesDocumentKind }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    requestSalesPrintLayout(undefined, AbortSignal.timeout(5000))
      .then((saved) => {
        if (active) {
          setLayout(saved || 'sales_tax');
          setInherited(!saved);
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load Sales print layout');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function showPreview(selectedLayout = layout, selectedKind = kind) {
    setPreviewing(true);
    try {
      const { generateSalesDocumentPdf } = await import('../../../lib/pdf-sales-document');
      const pdf = await generateSalesDocumentPdf(selectedKind, sampleDocument(selectedKind), selectedLayout);
      setPreview({ url: URL.createObjectURL(pdf.output('blob')), layout: selectedLayout, kind: selectedKind });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate preview');
    } finally {
      setPreviewing(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      await requestSalesPrintLayout(layout);
      setInherited(false);
      toast.success('Sales layout saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save Sales layout');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Sales Layout</h1>
        <p className="mt-1 text-sm text-gray-600">Choose a print layout for sales orders, delivery notes, invoices and returns.</p>
      </header>
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Sales layout…
        </p>
      ) : loadError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-white p-5">
          <p className="text-sm text-red-700">{loadError}</p>
          <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => {
            setLoading(true);
            setLoadError('');
            setAttempt((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
            <fieldset disabled={saving || previewing} className="space-y-3">
              <legend className="text-base font-semibold text-gray-900">Print layout</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {SALES_PRINT_LAYOUTS.map((option) => (
                  <label key={option.value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${layout === option.value ? 'border-[#014582] bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <input type="radio" name="sales-layout" value={option.value}
                      className="mt-0.5 self-start accent-[#014582]" checked={layout === option.value}
                      onChange={() => {
                        setLayout(option.value);
                        void showPreview(option.value);
                      }} />
                    <span>
                      <span className="block font-semibold text-gray-900">{option.label}</span>
                      <span className="block text-xs text-gray-600">{option.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="text-sm text-gray-600">
              Branding and FBR settings are managed in <Link href="/settings/pdf-reports" className="font-medium text-[#014582] underline">PDF Reports</Link>.
              {inherited && ' Save a layout to set it for the Sales module.'}
            </p>
            <button type="button" disabled={saving} onClick={save}
              className="inline-flex items-center gap-2 rounded-lg bg-[#014582] px-4 py-2 text-sm font-semibold text-white hover:bg-[#01366a] disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Sales Layout
            </button>
          </section>
          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-semibold text-gray-900">Print preview</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 text-sm font-medium text-gray-700">
                Document
                <select className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
                  value={kind} disabled={previewing}
                  onChange={(event) => {
                    const selected = event.target.value as SalesDocumentKind;
                    setKind(selected);
                    if (preview) void showPreview(layout, selected);
                  }}>
                  {documents.map((document) => <option key={document.kind} value={document.kind}>{document.label}</option>)}
                </select>
              </label>
              <button type="button" disabled={previewing || saving} onClick={() => showPreview()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#014582] px-4 py-2 text-sm font-semibold text-[#014582] hover:bg-blue-50 disabled:opacity-50">
                {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Preview PDF
              </button>
            </div>
            {preview?.kind === kind && preview.layout === layout && (
              <iframe title="Sales layout PDF preview" src={preview.url} className="h-[650px] w-full rounded-lg border border-gray-200" />
            )}
          </section>
        </div>
      )}
    </main>
  );
}

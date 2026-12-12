'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Eye, Loader2, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import type { PurchaseDocument } from '../../../lib/pdf-purchase-document';
import {
  DEFAULT_PURCHASE_PRINT_SETTINGS,
  PURCHASE_PRINT_LAYOUTS,
  type PurchasePrintLayout,
  requestPurchasePrintSettings,
  type PurchasePrintSettings,
} from '../../../lib/purchase-print-settings';

const companyFields = [
  ['companyName', 'Company name'],
  ['companyPhone', 'Telephone'],
  ['strn', 'STRN'],
  ['ntn', 'NTN'],
] as const;

const toggles = [
  ['showLogo', 'Show logo'],
  ['showSignature', 'Show signature box'],
  ['showPageNumbers', 'Show page numbers'],
] as const;

const assetFields = [
  ['logo', 'Company logo'],
  ['signature', 'Signature image'],
] as const;

const sampleItem = {
  id: 'sample-item', productId: 'sample-product', productName: 'Packing cartons',
  sku: 'CTN-100', quantity: 12, unitPrice: 500, discount: 0, taxRate: 18,
  taxAmount: 1080, lineTotal: 7080,
};
const sampleParty = {
  id: 'sample', supplierId: 'sample-supplier', supplierName: 'Sample Supplier',
  supplierAddress: 'Industrial Area, Lahore', createdAt: '', updatedAt: '',
  supplierPhone: '+92 42 1234 5678',
};
const sampleAmounts = { subtotal: 6000, grandTotal: 7080, totalItems: 1 };

function sampleDocument(kind: PurchaseDocument['kind']): PurchaseDocument {
  const date = new Date().toISOString();
  if (kind === 'receipt') return {
    kind,
    data: {
      ...sampleParty, grnNumber: 'GRN-001', purchaseOrderNumber: 'PO-001', purchaseOrderId: 'sample',
      receivingDate: date, status: 'Partially Received', createdBy: '', isActive: true, isDeleted: false,
      totalItems: 1, totalOrderedQty: 12, totalReceivedQty: 10, receivingProgress: 83,
      items: [{
        ...sampleItem, goodsReceivingId: 'sample', purchaseOrderItemId: 'sample-item',
        orderedQuantity: 12, receivingQuantity: 10, remainingQuantity: 2, previouslyReceivedQty: 0,
        unit: 'pcs', isFullyReceived: false, isPartiallyReceived: true,
      }],
    },
  };
  if (kind === 'order') return {
    kind,
    data: {
      ...sampleParty, ...sampleAmounts, orderNumber: 'PO-001', orderDate: date,
      status: 'Approved', totalDiscount: 0,
      expectedDeliveryDate: date,
      location: { name: 'Main Warehouse', address: 'Karachi, Pakistan' },
      creator: { firstName: 'Procurement', lastName: 'Team' },
      supplier: { code: 'SUP-0254', paymentTerms: 'Net 30 days' },
      notes: 'Quote the purchase order number on delivery notes and invoices.',
      items: [
        { ...sampleItem, orderId: 'sample', createdAt: '', updatedAt: '',
          product: { stockUnitName: 'PCS' } },
        { ...sampleItem, id: 'sample-item-2', sku: 'TPE-48', productName: 'Packing tape',
          orderId: 'sample', createdAt: '', updatedAt: '', quantity: 5, unitPrice: 100,
          taxAmount: 90, lineTotal: 590, product: { stockUnitName: 'PCS' } },
      ],
      subtotal: 6500, grandTotal: 7670, totalTax: 1170, totalItems: 2,
    },
  };
  if (kind === 'return') return {
    kind,
    data: {
      ...sampleParty, returnNumber: 'PR-001', returnDate: date, grnNumber: 'GRN-001',
      purchaseInvoiceNumber: 'PI-001', returnReason: 'Damaged packaging', status: 'Processed',
      totalReturnQty: 2, returnAmount: 1000, grandTotal: 1000, createdBy: '', isActive: true,
      isDeleted: false, totalItems: 1,
      items: [{
        ...sampleItem, returnId: 'sample', purchasedQuantity: 12, previouslyReturned: 0,
        availableQuantity: 10, returnQuantity: 2, isBoxBased: false, lineTotal: 1000,
        returnReason: 'Damaged packaging', condition: 'Damaged',
      }],
    },
  };
  return {
    kind,
    data: {
      ...sampleParty, ...sampleAmounts, invoiceNumber: 'PI-001', invoiceDate: date, dueDate: date,
      purchaseOrderNumber: 'PO-001', grnNumber: 'GRN-001', paymentTerms: 'Net 30',
      discountTotal: 0, taxTotal: 1080, paidAmount: 0, outstanding: 7080,
      invoiceStatus: 'Posted', paymentStatus: 'Unpaid', createdBy: '', isActive: true,
      isDeleted: false, totalQuantity: 12, isOverdue: false, paidPercentage: 0,
      items: [{ ...sampleItem, invoiceId: 'sample' }],
    },
  };
}

const inputClass = 'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#014582] focus:outline-none focus:ring-1 focus:ring-[#014582]';
const secondaryButton = 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#014582] px-4 py-2 text-sm font-semibold text-[#014582] hover:bg-blue-50 disabled:opacity-50';

export default function PurchaseLayoutPage() {
  const [settings, setSettings] = useState(DEFAULT_PURCHASE_PRINT_SETTINGS);
  const [files, setFiles] = useState<Partial<Record<'logo' | 'signature', File>>>({});
  const [kind, setKind] = useState<PurchaseDocument['kind']>('order');
  const [preview, setPreview] = useState<{ url: string; kind: PurchaseDocument['kind']; layout: PurchasePrintLayout }>();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    let active = true;
    requestPurchasePrintSettings()
      .then((saved) => {
        if (active) setSettings(saved);
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : 'Could not load purchase print settings');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [loadAttempt]);

  function retry() {
    setLoading(true);
    setLoadError('');
    setLoadAttempt((attempt) => attempt + 1);
  }

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const form = new FormData();
      for (const [key, value] of Object.entries(settings)) {
        if (key === 'id' || key === 'updatedAt') continue;
        form.set(key, typeof value === 'string' ? value.trim() : String(value));
      }
      for (const [key, file] of Object.entries(files)) {
        if (file) form.set(key, file);
      }
      setSettings(await requestPurchasePrintSettings(form));
      setFiles({});
      toast.success('Purchase layout saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save purchase layout');
    } finally {
      setSaving(false);
    }
  }

  async function showPreview(layout = settings.layout, documentKind = kind) {
    setPreviewing(true);
    const logoUrl = files.logo ? URL.createObjectURL(files.logo) : '';
    const signatureUrl = files.signature ? URL.createObjectURL(files.signature) : '';
    try {
      const { generatePurchaseDocumentPdf } = await import('../../../lib/pdf-purchase-document');
      const draft: PurchasePrintSettings = {
        ...settings,
        layout,
        logo: logoUrl || settings.logo,
        signature: signatureUrl || settings.signature,
      };
      const pdf = await generatePurchaseDocumentPdf(
        sampleDocument(documentKind),
        { name: 'Bisonstechs ERP', address: 'Karachi, Pakistan' },
        draft
      );
      setPreview({ url: URL.createObjectURL(pdf.output('blob')), kind: documentKind, layout });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate PDF preview');
    } finally {
      if (logoUrl) URL.revokeObjectURL(logoUrl);
      if (signatureUrl) URL.revokeObjectURL(signatureUrl);
      setPreviewing(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Purchase Layout</h1>
        <p className="mt-1 text-sm text-gray-600">
          Choose a layout for purchase orders, goods receiving notes, invoices and returns.
        </p>
      </header>

      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading purchase layout…
        </p>
      ) : loadError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-white p-5">
          <p className="text-sm text-red-700">{loadError}</p>
          <button type="button" onClick={retry} className={secondaryButton}>Retry</button>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <form onSubmit={save} className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
            <fieldset disabled={saving || previewing} className="space-y-3">
              <legend className="text-base font-semibold text-gray-900">Print layout</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {PURCHASE_PRINT_LAYOUTS.map(({ value, label, description }) => (
                  <label key={value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${settings.layout === value ? 'border-[#014582] bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <input type="radio" name="purchase-layout" value={value}
                      className="mt-0.5 self-start accent-[#014582]" checked={settings.layout === value}
                      onChange={() => {
                        setSettings((current) => ({ ...current, layout: value }));
                        void showPreview(value);
                      }} />
                    <span>
                      <span className="block font-semibold text-gray-900">{label}</span>
                      <span className="block text-xs text-gray-600">{description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset disabled={saving} className="space-y-4 border-t border-gray-100 pt-4">
              <legend className="text-base font-semibold text-gray-900">Company details</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                {companyFields.map(([key, label]) => (
                  <label key={key} className="text-sm font-medium text-gray-700">
                    {label}
                    <input className={inputClass} value={settings[key]} maxLength={120}
                      onChange={(event) => setSettings({ ...settings, [key]: event.target.value })} />
                  </label>
                ))}
              </div>
              <label className="block text-sm font-medium text-gray-700">
                Company address
                <textarea className={inputClass} value={settings.companyAddress} rows={2} maxLength={350}
                  onChange={(event) => setSettings({ ...settings, companyAddress: event.target.value })} />
              </label>
            </fieldset>

            <fieldset disabled={saving} className="space-y-4 border-t border-gray-100 pt-4">
              <legend className="pr-2 text-base font-semibold text-gray-900">Branding and footer</legend>
              {assetFields.map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <label className="block text-sm font-medium text-gray-700">
                    {label}
                    <input className={inputClass} type="file" accept="image/png,image/jpeg,image/webp"
                      key={String(Boolean(files[key]))}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        if (file.size > 5 * 1024 * 1024) {
                          event.target.value = '';
                          toast.error('Choose an image smaller than 5 MB');
                          return;
                        }
                        setFiles({ ...files, [key]: file });
                      }} />
                  </label>
                  {(files[key] || settings[key]) && (
                    <div className="flex items-center justify-between gap-2 text-sm text-gray-600">
                      <span className="truncate">{files[key]?.name || 'Saved image'}</span>
                      <button type="button" className="font-medium text-red-700 hover:underline"
                        onClick={() => {
                          setFiles({ ...files, [key]: undefined });
                          setSettings({ ...settings, [key]: '' });
                        }}>
                        Remove {key}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap gap-x-5 gap-y-3">
                {toggles.map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-sm text-gray-700">
                    <input type="checkbox" checked={settings[key]} className="accent-[#014582]"
                      onChange={(event) => setSettings({ ...settings, [key]: event.target.checked })} />
                    {label}
                  </label>
                ))}
              </div>
              <label className="block text-sm font-medium text-gray-700">
                Footer text
                <input className={inputClass} value={settings.footerText} maxLength={140}
                  onChange={(event) => setSettings({ ...settings, footerText: event.target.value })} />
              </label>
            </fieldset>

            <button type="submit" disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#014582] px-4 py-2 text-sm font-semibold text-white hover:bg-[#01366a] disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Purchase Layout
            </button>
          </form>

          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-semibold text-gray-900">Print preview</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 text-sm font-medium text-gray-700">
                Document
                <select className={inputClass} value={kind} disabled={previewing}
                  onChange={(event) => {
                    const selected = event.target.value as PurchaseDocument['kind'];
                    setKind(selected);
                    if (preview) void showPreview(settings.layout, selected);
                  }}>
                  <option value="order">Purchase Order</option>
                  <option value="receipt">Goods Receiving Note</option>
                  <option value="invoice">Purchase Invoice</option>
                  <option value="return">Purchase Return</option>
                </select>
              </label>
              <button type="button" disabled={previewing || saving} onClick={() => showPreview()} className={secondaryButton}>
                {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Preview PDF
              </button>
            </div>
            {preview?.kind === kind && preview.layout === settings.layout && (
              <iframe title="Purchase layout PDF preview" src={preview.url}
                className="h-[650px] w-full rounded-lg border border-gray-200" />
            )}
          </section>
        </div>
      )}
    </main>
  );
}

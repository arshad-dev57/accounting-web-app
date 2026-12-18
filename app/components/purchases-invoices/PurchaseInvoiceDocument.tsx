'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Banknote,
  Building2,
  Check,
  ClipboardList,
  Edit3,
  ExternalLink,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Package,
  PenLine,
  Phone,
  Plus,
  Printer,
  Save,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  purchaseInvoiceService,
  type GRNSource,
  type PurchaseInvoiceLineDraft,
} from '../../api/purchaseinvoice/route';
import TaxRateSelect from '../../../components/TaxRateSelect';
import InstallmentSchedulePanel from '../../../components/installments/InstallmentSchedulePanel';
import PDFService from '../../../lib/pdf-service';
import EmailService from '../../../lib/email-service';
import { useCompanyBusinessConfig } from '../../../lib/company-business-config';
import {
  computeBaseAmount,
  fetchBaseCurrency,
  fetchCurrencies,
  lookupRate,
  type CurrencyMaster,
} from '../../../lib/multi-currency';
import { apiClient } from '@/lib/api-client';
import CreatePaymentFromInvoiceModal from '../purchases/CreatePaymentFromInvoiceModal';
import SupplierPickerModal, { type PickerSupplier } from './SupplierPickerModal';
import InvoiceItemPickerModal, { type InvoicePickerProduct } from './InvoiceItemPickerModal';
import InvoiceSourcePickerModal from './InvoiceSourcePickerModal';
import ConfirmationModal from './ConfirmationModal';
import {
  DELIVERY_TERMS,
  PAYMENT_TERM_OPTIONS,
  SHIPPING_METHODS,
  addDaysToDate,
  buildLineDraftsFromSources,
  lineNumericValue,
  parseNumericDraftInput,
  recalcLine,
  sourceDocNumber,
  toAmount,
  todayIso,
  type InvoiceSource,
  type InvoiceSourceType,
  type LocationOption,
} from './invoice-shared';

// ─── form state ────────────────────────────────────────────────

interface FormState {
  sourceType: InvoiceSourceType;
  selectedSources: InvoiceSource[];
  lineDrafts: PurchaseInvoiceLineDraft[];
  manualSupplier: PickerSupplier | null;
  locationId: string;
  supplierInvoiceNo: string;
  supplierInvoiceDate: string;
  referenceNo: string;
  invoiceDate: string;
  dueDate: string;
  paymentTerms: string;
  notes: string;
  internalNotes: string;
  termsConditions: string;
  billingAddress: string;
  deliveryAddress: string;
  shippingMethod: string;
  deliveryTerms: string;
  shippingCharges: string;
  otherCharges: string;
  roundOff: string;
  currencyId: string;
  exchangeRate: string;
  exchangeRateDate: string;
  isInstallmentPurchase: boolean;
  downPaymentAmount: string;
  installmentCount: string;
  installmentFrequency: string;
}

function emptyForm(sourceType: InvoiceSourceType, currencyId = ''): FormState {
  const today = todayIso();
  return {
    sourceType,
    selectedSources: [],
    lineDrafts: [],
    manualSupplier: null,
    locationId: '',
    supplierInvoiceNo: '',
    supplierInvoiceDate: '',
    referenceNo: '',
    invoiceDate: today,
    dueDate: addDaysToDate(today, 30),
    paymentTerms: 'Net 30',
    notes: '',
    internalNotes: '',
    termsConditions: '',
    billingAddress: '',
    deliveryAddress: '',
    shippingMethod: '',
    deliveryTerms: '',
    shippingCharges: '',
    otherCharges: '',
    roundOff: '',
    currencyId,
    exchangeRate: '1',
    exchangeRateDate: today,
    isInstallmentPurchase: false,
    downPaymentAmount: '',
    installmentCount: '6',
    installmentFrequency: 'monthly',
  };
}

const day = (value: any) => (value ? String(value).slice(0, 10) : '');
const numOrEmpty = (value: any) => (Number(value) ? String(Number(value)) : '');

function formFromInvoice(inv: any): FormState {
  const hasGrn =
    Boolean(inv.goodsReceivingId) ||
    (inv.sources || []).some((s: any) => String(s.sourceType).toUpperCase() === 'GRN');
  const sourceType: InvoiceSourceType =
    inv.invoiceType === 'Manual' ? 'manual' : hasGrn ? 'grn' : 'po';

  return {
    ...emptyForm(sourceType, inv.currencyId || ''),
    lineDrafts: (inv.items || []).map((item: any) =>
      recalcLine({
        productId: item.productId,
        productName: item.productName,
        sku: item.sku || item.product?.sku || '',
        purchaseOrderItemId: item.purchaseOrderItemId || null,
        quantity: Number(item.quantity) || 0,
        unitPrice: Number(item.unitPrice) || 0,
        discount: Number(item.discount) || 0,
        taxRate: Number(item.taxRate) || 0,
        subtotal: 0,
        discountAmount: 0,
        taxableAmount: 0,
        taxAmount: 0,
        lineTotal: 0,
        notes: item.notes || '',
      })
    ),
    locationId: inv.locationId || '',
    supplierInvoiceNo: inv.supplierInvoiceNo || '',
    supplierInvoiceDate: day(inv.supplierInvoiceDate),
    referenceNo: inv.referenceNo || '',
    invoiceDate: day(inv.invoiceDate),
    dueDate: day(inv.dueDate),
    paymentTerms: inv.paymentTerms || 'Net 30',
    notes: inv.notes || '',
    internalNotes: inv.internalNotes || '',
    termsConditions: inv.termsConditions || '',
    billingAddress: inv.billingAddress || '',
    deliveryAddress: inv.deliveryAddress || '',
    shippingMethod: inv.shippingMethod || '',
    deliveryTerms: inv.deliveryTerms || '',
    shippingCharges: numOrEmpty(inv.shippingCharges),
    otherCharges: numOrEmpty(inv.otherCharges),
    roundOff: numOrEmpty(inv.roundOff),
    currencyId: inv.currencyId || '',
    exchangeRate: inv.exchangeRate != null ? String(inv.exchangeRate) : '1',
    exchangeRateDate: day(inv.exchangeRateDate) || day(inv.invoiceDate),
    isInstallmentPurchase: Boolean(inv.isInstallmentPurchase),
    downPaymentAmount: numOrEmpty(inv.downPaymentAmount),
    installmentCount: inv.installmentCount ? String(inv.installmentCount) : '6',
    installmentFrequency: inv.installmentFrequency || 'monthly',
  };
}

// ─── small UI helpers ──────────────────────────────────────────

const inputCls =
  'w-full px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#014582]';

function Card({
  title,
  icon,
  action,
  children,
  className = '',
}: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white rounded-xl border border-gray-200 shadow-sm ${className}`}>
      <header className="flex items-center justify-between gap-3 px-4 md:px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm md:text-base font-bold text-gray-900 flex items-center gap-2">
          {icon}
          {title}
        </h3>
        {action}
      </header>
      <div className="px-4 md:px-5 py-2">{children}</div>
    </section>
  );
}

function Row({
  label,
  children,
  top = false,
}: {
  label: string;
  children: ReactNode;
  top?: boolean;
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-3 py-2.5 border-b border-gray-100 last:border-b-0 ${
        top ? 'items-start' : 'items-center'
      }`}
    >
      <span className="text-sm text-gray-500">{label}</span>
      <div className="text-sm font-medium text-gray-900 min-w-0 break-words">{children}</div>
    </div>
  );
}

function statusClasses(status: string) {
  switch (status) {
    case 'Draft':
      return 'bg-amber-100 text-amber-800';
    case 'Posted':
      return 'bg-blue-100 text-blue-700';
    case 'Partially Paid':
      return 'bg-purple-100 text-purple-700';
    case 'Paid':
      return 'bg-green-100 text-green-700';
    case 'Cancelled':
      return 'bg-red-100 text-red-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
}

const SOURCE_TABS: Array<{ type: InvoiceSourceType; label: string; icon: any }> = [
  { type: 'grn', label: 'From GRN', icon: Package },
  { type: 'po', label: 'From PO', icon: ClipboardList },
  { type: 'manual', label: 'Manual', icon: PenLine },
];

const formatDateLabel = (date?: string | null) =>
  date
    ? new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

// ─── component ─────────────────────────────────────────────────

export default function PurchaseInvoiceDocument({
  invoiceId,
  initialSource = 'grn',
  initialPoId,
  initialPoSearch,
  initialGrnId,
  initialGrnSearch,
}: {
  /** Omit to create a new invoice, pass an id to view / edit one */
  invoiceId?: string;
  initialSource?: InvoiceSourceType;
  /** Prefill From PO when opening from a purchase order action */
  initialPoId?: string;
  initialPoSearch?: string;
  /** Prefill From GRN when opening from a goods receiving action */
  initialGrnId?: string;
  initialGrnSearch?: string;
}) {
  const router = useRouter();
  const { showInstallmentPurchaseUi } = useCompanyBusinessConfig();
  const isCreate = !invoiceId;

  const [invoice, setInvoice] = useState<any | null>(null);
  const [loading, setLoading] = useState(Boolean(invoiceId));
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState<null | 'draft' | 'post' | 'action'>(null);
  const [error, setError] = useState('');
  const [prefillDone, setPrefillDone] = useState(false);

  const [form, setForm] = useState<FormState>(() => emptyForm(initialSource));
  const [locations, setLocations] = useState<LocationOption[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyMaster[]>([]);
  const [baseCurrency, setBaseCurrency] = useState<CurrencyMaster | null>(null);

  const [showSupplierPicker, setShowSupplierPicker] = useState(false);
  const [showItemPicker, setShowItemPicker] = useState(false);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showPostConfirm, setShowPostConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const isDraftInvoice = invoice?.invoiceStatus === 'Draft';
  const editable = isCreate || (editing && isDraftInvoice);
  const isManual = form.sourceType === 'manual';

  const patch = (changes: Partial<FormState>) => setForm((prev) => ({ ...prev, ...changes }));
  const fail = (message: string) => {
    setError(message);
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ─── data loading ────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, base] = await Promise.all([fetchCurrencies(true), fetchBaseCurrency()]);
        if (cancelled) return;
        setCurrencies(list);
        setBaseCurrency(base);
        setForm((prev) => ({ ...prev, currencyId: prev.currencyId || base?.id || '' }));
      } catch (e) {
        console.error('Failed to load currencies:', e);
      }
    })();
    (async () => {
      try {
        const res = await apiClient.get('/api/warehouse/locations');
        const list = Array.isArray(res.data) ? res.data : res.data?.data || [];
        if (!cancelled) {
          setLocations(
            list.map((loc: any) => ({ id: loc.id, name: loc.name, code: loc.code || undefined }))
          );
        }
      } catch (e) {
        console.error('Failed to load warehouses:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadInvoice = useCallback(async () => {
    if (!invoiceId) return;
    setLoading(true);
    try {
      const data = await purchaseInvoiceService.getInvoiceById(invoiceId);
      setInvoice(data);
      setForm(formFromInvoice(data));
      setEditing(false);
    } catch (e: any) {
      fail(e.message || 'Failed to load purchase invoice');
    } finally {
      setLoading(false);
    }
  }, [invoiceId]);

  useEffect(() => {
    void loadInvoice();
  }, [loadInvoice]);

  // Prefill PO / GRN when launched from those documents' "Create Invoice" action.
  useEffect(() => {
    if (!isCreate || prefillDone) return;
    const sourceType: InvoiceSourceType | null =
      initialPoId || initialPoSearch ? 'po' : initialGrnId || initialGrnSearch ? 'grn' : null;
    const sourceId = initialPoId || initialGrnId || '';
    const searchKey =
      (sourceType === 'po' ? initialPoSearch || initialPoId : initialGrnSearch || initialGrnId) || '';
    if (!sourceType || !searchKey) {
      setPrefillDone(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const results = await purchaseInvoiceService.searchAvailableSource(sourceType, searchKey, 30);
        const match =
          (sourceId ? results.find((row) => row.id === sourceId) : undefined) ||
          results.find((row: any) =>
            sourceType === 'po'
              ? row.orderNumber === searchKey || row.id === searchKey
              : row.grnNumber === searchKey || row.id === searchKey
          ) ||
          results[0] ||
          null;
        if (cancelled) return;
        if (!match) {
          setError(
            sourceType === 'po'
              ? 'This purchase order is not available for invoicing (already invoiced or not approved).'
              : 'This GRN is not available for invoicing.'
          );
          setPrefillDone(true);
          return;
        }

        const currencyId = match.currencyId || match.currency?.id || baseCurrency?.id || '';
        const exchangeRate =
          match.exchangeRate != null
            ? String(match.exchangeRate)
            : currencyId && currencyId === baseCurrency?.id
              ? '1'
              : '1';

        setForm((prev) => ({
          ...prev,
          sourceType,
          selectedSources: [match],
          lineDrafts: buildLineDraftsFromSources([match]),
          currencyId: currencyId || prev.currencyId,
          exchangeRate,
          exchangeRateDate: prev.invoiceDate,
        }));
      } catch (e: any) {
        if (!cancelled) setError(e?.message || 'Failed to load source document for invoice');
      } finally {
        if (!cancelled) setPrefillDone(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    isCreate,
    initialPoId,
    initialPoSearch,
    initialGrnId,
    initialGrnSearch,
    prefillDone,
    baseCurrency?.id,
  ]);

  // ─── derived values ──────────────────────────────────────────

  const calc = useMemo(() => {
    const subtotal = form.lineDrafts.reduce((s, l) => s + l.subtotal, 0);
    const discount = form.lineDrafts.reduce((s, l) => s + l.discountAmount, 0);
    const tax = form.lineDrafts.reduce((s, l) => s + l.taxAmount, 0);
    const shipping = Math.max(0, toAmount(form.shippingCharges));
    const other = Math.max(0, toAmount(form.otherCharges));
    const roundOff = toAmount(form.roundOff);
    return {
      subtotal,
      discount,
      tax,
      shipping,
      other,
      roundOff,
      grand: subtotal - discount + tax + shipping + other + roundOff,
    };
  }, [form.lineDrafts, form.shippingCharges, form.otherCharges, form.roundOff]);

  // Existing (non-editing) invoices show the stored figures
  const totals =
    !isCreate && !editing && invoice
      ? {
          subtotal: Number(invoice.subtotal) || 0,
          discount: Number(invoice.discountTotal) || 0,
          tax: Number(invoice.taxTotal) || 0,
          shipping: Number(invoice.shippingCharges) || 0,
          other: Number(invoice.otherCharges) || 0,
          roundOff: Number(invoice.roundOff) || 0,
          grand: Number(invoice.grandTotal) || 0,
        }
      : calc;

  const currency =
    currencies.find((c) => c.id === form.currencyId) ||
    (form.currencyId && form.currencyId === baseCurrency?.id ? baseCurrency : null) ||
    invoice?.currency ||
    baseCurrency ||
    null;
  const currencyCode = currency?.code || 'PKR';
  const isForeign = Boolean(
    form.currencyId && baseCurrency?.id && form.currencyId !== baseCurrency.id
  );
  const money = (amount: number | string | null | undefined) =>
    `${currencyCode} ${(Number(amount) || 0).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const baseMoney = (amount: number) =>
    `${baseCurrency?.code || 'PKR'} ${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  const plainMoney = (amount: number) => money(amount);

  const taxLabel = useMemo(() => {
    const rates = Array.from(
      new Set(form.lineDrafts.map((l) => lineNumericValue(l.taxRate)).filter((r) => r > 0))
    );
    return rates.length === 1 ? `Sales Tax (${rates[0]}%)` : 'Tax';
  }, [form.lineDrafts]);

  const hasUnits = form.lineDrafts.some((l) => Boolean(l.unit));
  const totalQty = form.lineDrafts.reduce((s, l) => s + lineNumericValue(l.quantity), 0);

  // supplier details shown in the Supplier card
  const party = useMemo(() => {
    if (!isCreate && invoice) {
      const s = invoice.supplier || {};
      return {
        name: invoice.supplierName || s.name || '',
        companyName: s.companyName || '',
        contact: s.contactPerson || '',
        phone: invoice.supplierPhone || s.phone || '',
        email: invoice.supplierEmail || s.email || '',
        address:
          invoice.supplierAddress ||
          [s.address, s.city, s.country].filter(Boolean).join(', '),
        tax: invoice.supplierTaxNumber || s.gstNumber || s.taxId || '',
      };
    }
    if (isManual && form.manualSupplier) {
      const s = form.manualSupplier;
      return {
        name: s.name,
        companyName: s.companyName || '',
        contact: s.contactPerson || '',
        phone: s.phone || '',
        email: s.email || '',
        address: [s.address, s.city, s.country].filter(Boolean).join(', '),
        tax: s.gstNumber || s.taxId || '',
      };
    }
    const src = form.selectedSources[0];
    if (!isManual && src) {
      return {
        name: src.supplierName || '',
        companyName: '',
        contact: '',
        phone: src.supplierPhone || '',
        email: src.supplierEmail || '',
        address: src.supplierAddress || '',
        tax: '',
      };
    }
    return null;
  }, [isCreate, invoice, isManual, form.manualSupplier, form.selectedSources]);

  const linkedDocs = useMemo(() => {
    const docs: Array<{ label: string; number: string; href: string; removeId?: string }> = [];
    const seen = new Set<string>();
    const add = (label: string, number: string | undefined | null, href: string, removeId?: string) => {
      if (!number) return;
      const key = `${label}:${number}`;
      if (seen.has(key)) return;
      seen.add(key);
      docs.push({ label, number, href, removeId });
    };
    const PO_HREF = '/purchases/purchaseorder';
    const GRN_HREF = '/purchases/goodsRecieving';

    if (!isCreate && invoice) {
      (invoice.sources || []).forEach((s: any) => {
        const isGrn = String(s.sourceType).toUpperCase() === 'GRN';
        add(isGrn ? 'Goods Receipt' : 'Purchase Order', s.sourceNumber, isGrn ? GRN_HREF : PO_HREF);
      });
      add('Purchase Order', invoice.purchaseOrderNumber, PO_HREF);
      add('Goods Receipt', invoice.grnNumber, GRN_HREF);
    } else {
      form.selectedSources.forEach((s) => {
        if (form.sourceType === 'grn') {
          add('Goods Receipt', sourceDocNumber(s, 'grn'), GRN_HREF, s.id);
          add('Purchase Order', (s as GRNSource).purchaseOrderNumber, PO_HREF);
        } else {
          add('Purchase Order', sourceDocNumber(s, 'po'), PO_HREF, s.id);
        }
      });
    }
    return docs;
  }, [isCreate, invoice, form.selectedSources, form.sourceType]);

  // ─── form handlers ───────────────────────────────────────────

  const resolveRate = async (currencyId: string, date: string) => {
    if (!currencyId || !baseCurrency?.id) return;
    if (currencyId === baseCurrency.id) {
      setForm((prev) => ({ ...prev, exchangeRate: '1' }));
      return;
    }
    try {
      const found = await lookupRate({
        fromCurrencyId: currencyId,
        toCurrencyId: baseCurrency.id,
        date,
      });
      if (found?.rate) setForm((prev) => ({ ...prev, exchangeRate: String(found.rate) }));
    } catch (e) {
      console.error('Failed to look up exchange rate:', e);
    }
  };

  const changeSourceType = (type: InvoiceSourceType) => {
    if (!isCreate || type === form.sourceType) return;
    setError('');
    setForm((prev) => ({
      ...prev,
      sourceType: type,
      selectedSources: [],
      manualSupplier: null,
      lineDrafts: [],
    }));
  };

  const selectManualSupplier = (supplier: PickerSupplier) => {
    const terms = supplier.paymentTerms || 'Net 30';
    const option = PAYMENT_TERM_OPTIONS.find((o) => o.value === terms);
    const currencyId = supplier.currencyId || supplier.currency?.id || baseCurrency?.id || '';
    setForm((prev) => ({
      ...prev,
      manualSupplier: supplier,
      paymentTerms: terms,
      dueDate:
        option && option.days !== null ? addDaysToDate(prev.invoiceDate, option.days) : prev.dueDate,
      currencyId,
      exchangeRate: !currencyId || currencyId === baseCurrency?.id ? '1' : prev.exchangeRate,
      exchangeRateDate: prev.invoiceDate,
    }));
    void resolveRate(currencyId, form.invoiceDate);
  };

  const toggleSource = (source: InvoiceSource) => {
    const type = form.sourceType;
    const poId = (source as GRNSource).purchaseOrderId;
    const samePo = (s: InvoiceSource) =>
      type === 'grn' && Boolean(poId) && (s as GRNSource).purchaseOrderId === poId;
    const exists = form.selectedSources.some((s) => s.id === source.id || samePo(s));

    let selected: InvoiceSource[];
    if (exists) {
      selected = form.selectedSources.filter((s) => !(s.id === source.id || samePo(s)));
    } else {
      if (form.selectedSources.length > 0 && form.selectedSources[0].supplierId !== source.supplierId) {
        fail('All selected documents must belong to the same supplier');
        return;
      }
      selected = [...form.selectedSources, source];
    }

    const primary = selected[0];
    const currencyId =
      primary?.currencyId || primary?.currency?.id || baseCurrency?.id || form.currencyId || '';
    const exchangeRate =
      primary?.exchangeRate != null
        ? String(primary.exchangeRate)
        : currencyId && currencyId === baseCurrency?.id
          ? '1'
          : form.exchangeRate || '1';

    setError('');
    setForm({
      ...form,
      selectedSources: selected,
      lineDrafts: buildLineDraftsFromSources(selected),
      currencyId,
      exchangeRate,
      exchangeRateDate: form.invoiceDate,
    });
    if (primary && primary.exchangeRate == null && currencyId !== baseCurrency?.id) {
      void resolveRate(currencyId, form.invoiceDate);
    }
  };

  const updateLine = (
    index: number,
    field: keyof PurchaseInvoiceLineDraft,
    value: number | string
  ) => {
    setForm((prev) => {
      const lines = [...prev.lineDrafts];
      let next: any = value;
      const max = lines[index]?.maxQuantity;
      if (field === 'quantity' && typeof next === 'number' && typeof max === 'number') {
        next = Math.min(next, max);
      }
      lines[index] = recalcLine({ ...lines[index], [field]: next });
      return { ...prev, lineDrafts: lines };
    });
  };

  const normalizeLine = (index: number, field: 'quantity' | 'unitPrice' | 'discount') => {
    if (form.lineDrafts[index]?.[field] === '') updateLine(index, field, 0);
  };

  const removeLine = (index: number) =>
    setForm((prev) => ({ ...prev, lineDrafts: prev.lineDrafts.filter((_, i) => i !== index) }));

  const addProducts = (products: InvoicePickerProduct[]) => {
    setForm((prev) => {
      const existing = new Set(prev.lineDrafts.map((l) => l.productId));
      const fresh = products
        .filter((p) => !existing.has(p.id))
        .map((p) =>
          recalcLine({
            productId: p.id,
            productName: p.name,
            sku: p.sku || '',
            unit: p.purchaseUnitName || p.stockUnitName || 'Pcs',
            quantity: 1,
            unitPrice: Number(p.costPrice ?? p.averageCost ?? p.landingCost ?? 0),
            discount: 0,
            taxRate: Number(p.taxRate || 0),
            subtotal: 0,
            discountAmount: 0,
            taxableAmount: 0,
            taxAmount: 0,
            lineTotal: 0,
            notes: '',
          })
        );
      return { ...prev, lineDrafts: [...prev.lineDrafts, ...fresh] };
    });
  };

  const changePaymentTerms = (term: string) => {
    setForm((prev) => {
      const option = PAYMENT_TERM_OPTIONS.find((o) => o.value === term);
      return {
        ...prev,
        paymentTerms: term,
        isInstallmentPurchase: term === 'Installment' ? true : prev.isInstallmentPurchase,
        dueDate:
          option && option.days !== null ? addDaysToDate(prev.invoiceDate, option.days) : prev.dueDate,
      };
    });
  };

  const changeInvoiceDate = (value: string) => {
    setForm((prev) => {
      const option = PAYMENT_TERM_OPTIONS.find((o) => o.value === prev.paymentTerms);
      return {
        ...prev,
        invoiceDate: value,
        exchangeRateDate: value,
        dueDate:
          option && option.days !== null ? addDaysToDate(value, option.days) : prev.dueDate,
      };
    });
  };

  const changeCurrency = (currencyId: string) => {
    setForm((prev) => ({
      ...prev,
      currencyId,
      exchangeRate: baseCurrency?.id && currencyId === baseCurrency.id ? '1' : prev.exchangeRate,
      exchangeRateDate: prev.invoiceDate,
    }));
    void resolveRate(currencyId, form.invoiceDate);
  };

  // ─── saving ──────────────────────────────────────────────────

  const validate = (): string | null => {
    if (isCreate) {
      if (isManual) {
        if (!form.manualSupplier) return 'Please select a supplier';
      } else if (!form.selectedSources.length) {
        return `Please add at least one ${form.sourceType === 'grn' ? 'goods receiving note' : 'purchase order'}`;
      }
    }
    if (form.lineDrafts.length === 0) return 'Add at least one item to the invoice';
    const bad = form.lineDrafts.find((l) => !(lineNumericValue(l.quantity) > 0));
    if (bad) return `Quantity must be greater than 0 for "${bad.productName}"`;
    if (!form.invoiceDate) return 'Invoice date is required';
    if (!form.dueDate) return 'Due date is required';
    if (form.dueDate < form.invoiceDate) return 'Due date cannot be earlier than the invoice date';
    if (calc.grand < 0) return 'Invoice total cannot be negative';
    return null;
  };

  const numericLines = () =>
    form.lineDrafts.map((line) => ({
      ...line,
      quantity: lineNumericValue(line.quantity),
      unitPrice: lineNumericValue(line.unitPrice),
      discount: lineNumericValue(line.discount),
    }));

  const saveNew = async (post: boolean) => {
    const problem = validate();
    if (problem) return fail(problem);

    setError('');
    setSubmitting(post ? 'post' : 'draft');
    try {
      const trim = (v: string) => v.trim() || undefined;
      const payload: any = {
        invoiceDate: form.invoiceDate,
        dueDate: form.dueDate,
        paymentTerms: form.paymentTerms || 'Net 30',
        notes: trim(form.notes),
        internalNotes: trim(form.internalNotes),
        termsConditions: trim(form.termsConditions),
        supplierInvoiceNo: trim(form.supplierInvoiceNo),
        supplierInvoiceDate: form.supplierInvoiceDate || undefined,
        referenceNo: trim(form.referenceNo),
        billingAddress: trim(form.billingAddress),
        deliveryAddress: trim(form.deliveryAddress),
        shippingMethod: trim(form.shippingMethod),
        deliveryTerms: trim(form.deliveryTerms),
        shippingCharges: calc.shipping,
        otherCharges: calc.other,
        roundOff: calc.roundOff,
        locationId: form.locationId || undefined,
        currencyId: form.currencyId || undefined,
        exchangeRate: Number(form.exchangeRate) || 1,
        exchangeRateDate: form.exchangeRateDate || form.invoiceDate,
        items: numericLines(),
        saveAsDraft: !post,
      };

      if (form.isInstallmentPurchase) {
        payload.isInstallmentPurchase = true;
        payload.downPaymentAmount = Number(form.downPaymentAmount) || 0;
        payload.installmentCount = parseInt(form.installmentCount, 10) || 1;
        payload.installmentFrequency = form.installmentFrequency || 'monthly';
      }

      let created: any;
      if (isManual) {
        payload.supplierId = form.manualSupplier!.id;
        created = await purchaseInvoiceService.createManualInvoice(payload);
      } else {
        if (form.sourceType === 'grn') {
          payload.goodsReceivingIds = form.selectedSources.flatMap((s) =>
            (s as GRNSource).goodsReceivingIds?.length ? (s as GRNSource).goodsReceivingIds! : [s.id]
          );
          if (payload.goodsReceivingIds.length === 1) {
            payload.goodsReceivingId = payload.goodsReceivingIds[0];
          }
        } else {
          payload.purchaseOrderIds = form.selectedSources.map((s) => s.id);
          if (form.selectedSources.length === 1) payload.purchaseOrderId = form.selectedSources[0].id;
        }
        created = await purchaseInvoiceService.createInvoice(payload);
      }

      if (created?.id) router.replace(`/purchases/invoices/${created.id}`);
      else router.push('/purchases/invoices');
    } catch (e: any) {
      fail(e.message || 'Failed to save purchase invoice');
    } finally {
      setSubmitting(null);
    }
  };

  const saveExisting = async (post: boolean) => {
    if (!invoiceId) return;
    const problem = validate();
    if (problem) return fail(problem);

    setError('');
    setSubmitting(post ? 'post' : 'draft');
    try {
      await purchaseInvoiceService.updateInvoice(invoiceId, {
        supplierInvoiceNo: form.supplierInvoiceNo.trim(),
        supplierInvoiceDate: form.supplierInvoiceDate,
        referenceNo: form.referenceNo.trim(),
        invoiceDate: form.invoiceDate,
        dueDate: form.dueDate,
        paymentTerms: form.paymentTerms,
        notes: form.notes.trim(),
        internalNotes: form.internalNotes.trim(),
        termsConditions: form.termsConditions.trim(),
        billingAddress: form.billingAddress.trim(),
        deliveryAddress: form.deliveryAddress.trim(),
        shippingMethod: form.shippingMethod.trim(),
        deliveryTerms: form.deliveryTerms.trim(),
        shippingCharges: calc.shipping,
        otherCharges: calc.other,
        roundOff: calc.roundOff,
        locationId: form.locationId,
        currencyId: form.currencyId || undefined,
        exchangeRate: Number(form.exchangeRate) || 1,
        exchangeRateDate: form.exchangeRateDate || form.invoiceDate,
        items: form.lineDrafts.map((l) => ({
          productId: l.productId,
          productName: l.productName,
          sku: l.sku,
          purchaseOrderItemId: l.purchaseOrderItemId,
          quantity: lineNumericValue(l.quantity),
          unitPrice: lineNumericValue(l.unitPrice),
          discount: lineNumericValue(l.discount),
          taxRate: lineNumericValue(l.taxRate),
          notes: l.notes || '',
        })) as any,
      });
      if (post) await purchaseInvoiceService.postInvoice(invoiceId);
      await loadInvoice();
    } catch (e: any) {
      fail(e.message || 'Failed to save purchase invoice');
    } finally {
      setSubmitting(null);
    }
  };

  const postExisting = async () => {
    if (!invoiceId) return;
    setSubmitting('post');
    setError('');
    try {
      await purchaseInvoiceService.postInvoice(invoiceId);
      setShowPostConfirm(false);
      await loadInvoice();
    } catch (e: any) {
      setShowPostConfirm(false);
      fail(e.message || 'Failed to post invoice');
    } finally {
      setSubmitting(null);
    }
  };

  const cancelExisting = async () => {
    if (!invoiceId) return;
    setSubmitting('action');
    try {
      await purchaseInvoiceService.cancelInvoice(invoiceId, cancelReason || 'Cancelled by user');
      setShowCancelConfirm(false);
      setCancelReason('');
      await loadInvoice();
    } catch (e: any) {
      setShowCancelConfirm(false);
      fail(e.message || 'Failed to cancel invoice');
    } finally {
      setSubmitting(null);
    }
  };

  const deleteExisting = async () => {
    if (!invoiceId) return;
    setSubmitting('action');
    try {
      await purchaseInvoiceService.deleteInvoice(invoiceId);
      router.push('/purchases/invoices');
    } catch (e: any) {
      setShowDeleteConfirm(false);
      fail(e.message || 'Failed to delete invoice');
      setSubmitting(null);
    }
  };

  const downloadReport = async (print = false) => {
    if (!invoice) return;
    try {
      const document = { kind: 'invoice' as const, data: invoice };
      if (print) {
        await PDFService.printPurchaseDocumentPDF(document);
      } else {
        await PDFService.downloadPurchaseDocumentPDF(document);
      }
    } catch (e: any) {
      fail(e.message || 'Failed to generate the report');
    }
  };

  const sendEmail = async () => {
    if (!invoice) return;
    if (!invoice.supplierEmail) {
      return fail('Supplier email is not available for this invoice. Please add the supplier email first.');
    }
    setSubmitting('action');
    try {
      const blob = await PDFService.generatePurchaseDocumentPDFBlob({ kind: 'invoice', data: invoice });
      await EmailService.sendInvoiceEmail(invoice, blob);
      alert('Invoice sent successfully!');
    } catch (e: any) {
      fail(e.message || 'Failed to send invoice email');
    } finally {
      setSubmitting(null);
    }
  };

  // ─── render ──────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#014582]" />
      </div>
    );
  }

  if (!isCreate && !invoice) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-3">
        <AlertCircle className="w-10 h-10 mx-auto text-red-400" />
        <p className="text-gray-700 font-semibold">{error || 'Purchase invoice not found'}</p>
        <Link href="/purchases/invoices" className="text-sm font-semibold text-[#014582] hover:underline">
          Back to purchase invoices
        </Link>
      </div>
    );
  }

  const status: string = isCreate ? 'Draft' : invoice.invoiceStatus;
  const canRecordPayment =
    !isCreate &&
    Number(invoice.outstanding) > 0 &&
    !['Draft', 'Cancelled', 'Paid'].includes(invoice.invoiceStatus);
  const busy = submitting !== null;

  const primaryBtn =
    'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800 shadow-sm disabled:opacity-50 transition-colors';
  const outlineBtn =
    'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-white text-gray-800 border border-gray-300 hover:bg-gray-50 disabled:opacity-50 transition-colors';

  return (
    <div className="max-w-6xl mx-auto space-y-4 md:space-y-5 pb-10">
      {/* ── Header ── */}
      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
        <div>
          <Link
            href="/purchases/invoices"
            className="inline-flex items-center gap-1 text-xs font-semibold text-gray-500 hover:text-[#014582] mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Purchase invoices
          </Link>
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Purchase Invoice</h1>
          <div className="flex flex-wrap items-center gap-2 mt-1 text-sm md:text-base text-gray-700">
            <span className="font-semibold">{isCreate ? 'New invoice' : invoice.invoiceNumber}</span>
            <span className="text-gray-300">|</span>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-md ${statusClasses(status)}`}>
              {status === 'Partially Paid' ? 'Partial' : status}
            </span>
            {!isCreate && invoice.invoiceType === 'Manual' && (
              <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-100">
                Manual
              </span>
            )}
            {!isCreate && invoice.isOverdue && (
              <span className="text-[10px] font-bold text-red-600">OVERDUE</span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isCreate && (
            <>
              <button type="button" onClick={() => saveNew(true)} disabled={busy} className={primaryBtn}>
                {submitting === 'post' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Post Invoice
              </button>
            </>
          )}

          {!isCreate && editing && isDraftInvoice && (
            <>
              <button
                type="button"
                onClick={() => {
                  setForm(formFromInvoice(invoice));
                  setEditing(false);
                  setError('');
                }}
                disabled={busy}
                className={outlineBtn}
              >
                <X className="w-4 h-4" /> Discard
              </button>
              <button type="button" onClick={() => saveExisting(false)} disabled={busy} className={outlineBtn}>
                {submitting === 'draft' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
              <button type="button" onClick={() => saveExisting(true)} disabled={busy} className={primaryBtn}>
                {submitting === 'post' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Post Invoice
              </button>
            </>
          )}

          {!isCreate && !editing && (
            <>
              <button type="button" onClick={() => downloadReport()} disabled={busy} className={outlineBtn}>
                <FileText className="w-4 h-4" /> Report
              </button>
              <button type="button" onClick={() => downloadReport(true)} disabled={busy} className={outlineBtn}>
                <Printer className="w-4 h-4" /> Print
              </button>
              {isDraftInvoice ? (
                <>
                  <button type="button" onClick={() => setEditing(true)} disabled={busy} className={outlineBtn}>
                    <Edit3 className="w-4 h-4" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    disabled={busy}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-white text-red-600 border border-red-200 hover:bg-red-50 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                  <button type="button" onClick={() => setShowPostConfirm(true)} disabled={busy} className={primaryBtn}>
                    <Send className="w-4 h-4" /> Post Invoice
                  </button>
                </>
              ) : (
                <>
                  <button type="button" onClick={sendEmail} disabled={busy} className={outlineBtn}>
                    {submitting === 'action' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                    Send Email
                  </button>
                  {invoice.canCancel && (
                    <button
                      type="button"
                      onClick={() => setShowCancelConfirm(true)}
                      disabled={busy}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-white text-orange-600 border border-orange-200 hover:bg-orange-50 disabled:opacity-50"
                    >
                      <Ban className="w-4 h-4" /> Cancel Invoice
                    </button>
                  )}
                  {canRecordPayment && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          router.push(
                            `/purchases/credit-notes?supplierId=${encodeURIComponent(invoice.supplierId)}&invoiceId=${encodeURIComponent(invoice.id)}`
                          )
                        }
                        className={outlineBtn}
                      >
                        <FileText className="w-4 h-4" /> Credit Note
                      </button>
                      <button type="button" onClick={() => setShowPaymentModal(true)} className={primaryBtn}>
                        <Banknote className="w-4 h-4" /> Record Payment
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <p className="flex-1">{error}</p>
          <button type="button" onClick={() => setError('')} className="text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ── Source switch (new invoices only) ── */}
      {isCreate && (
        <div className="grid grid-cols-3 gap-2 max-w-xl">
          {SOURCE_TABS.map(({ type, label, icon: Icon }) => (
            <button
              key={type}
              type="button"
              onClick={() => changeSourceType(type)}
              className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-sm font-semibold transition-all ${
                form.sourceType === type
                  ? 'bg-[#014582] text-white border-[#014582] shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-[#014582]/40'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      )}

      {/* ── Supplier / Linked docs  |  Invoice details ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5 items-start">
        <div className="space-y-4 md:space-y-5">
          <Card
            title="Supplier"
            icon={<Building2 className="w-4 h-4 text-[#014582]" />}
            action={
              isCreate && isManual && form.manualSupplier ? (
                <button
                  type="button"
                  onClick={() => setShowSupplierPicker(true)}
                  className="text-xs font-semibold text-[#014582] hover:underline"
                >
                  Change
                </button>
              ) : undefined
            }
          >
            {party ? (
              <>
                <Row label="Supplier">
                  <span className="font-semibold">{party.name}</span>
                  {party.companyName && party.companyName !== party.name ? (
                    <span className="block text-xs font-normal text-gray-500">{party.companyName}</span>
                  ) : null}
                </Row>
                {party.contact ? <Row label="Contact">{party.contact}</Row> : null}
                {party.phone ? (
                  <Row label="Phone">
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-gray-400" /> {party.phone}
                    </span>
                  </Row>
                ) : null}
                {party.email ? (
                  <Row label="Email">
                    <span className="inline-flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-gray-400" /> {party.email}
                    </span>
                  </Row>
                ) : null}
                {party.address ? (
                  <Row label="Address" top>
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" /> {party.address}
                    </span>
                  </Row>
                ) : null}
                {party.tax ? <Row label="Tax / GST No.">{party.tax}</Row> : null}
              </>
            ) : isManual ? (
              <button
                type="button"
                onClick={() => setShowSupplierPicker(true)}
                className="my-2 w-full flex items-center justify-center gap-2 px-4 py-6 border-2 border-dashed border-gray-300 rounded-xl text-sm font-semibold text-[#014582] hover:border-[#014582] hover:bg-[#014582]/5 transition-all"
              >
                <Building2 className="w-5 h-5" />
                Select supplier
              </button>
            ) : (
              <p className="py-6 text-center text-sm text-gray-400">
                The supplier is taken from the {form.sourceType === 'grn' ? 'GRN' : 'purchase order'} you link
                below.
              </p>
            )}
          </Card>

          <Card
            title="Linked Documents"
            icon={<ClipboardList className="w-4 h-4 text-[#014582]" />}
            action={
              isCreate && !isManual ? (
                <button
                  type="button"
                  onClick={() => setShowSourcePicker(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#014582] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add {form.sourceType === 'grn' ? 'GRN' : 'PO'}
                </button>
              ) : undefined
            }
          >
            {linkedDocs.length > 0 ? (
              linkedDocs.map((doc) => (
                <Row key={`${doc.label}-${doc.number}`} label={doc.label}>
                  <span className="inline-flex items-center gap-2">
                    <Link
                      href={doc.href}
                      className="inline-flex items-center gap-1 font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"
                    >
                      {doc.number}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                    {doc.removeId && isCreate ? (
                      <button
                        type="button"
                        onClick={() => {
                          const src = form.selectedSources.find((s) => s.id === doc.removeId);
                          if (src) toggleSource(src);
                        }}
                        className="text-gray-300 hover:text-red-500"
                        title="Remove"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : null}
                  </span>
                </Row>
              ))
            ) : isManual ? (
              <p className="py-4 text-sm text-gray-500">
                {isCreate
                  ? 'Manual invoice — not linked to a purchase order or GRN.'
                  : 'Manual invoice — not linked to a purchase order or GRN.'}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => setShowSourcePicker(true)}
                className="my-2 w-full flex items-center justify-center gap-2 px-4 py-5 border-2 border-dashed border-gray-300 rounded-xl text-sm font-semibold text-[#014582] hover:border-[#014582] hover:bg-[#014582]/5 transition-all"
              >
                <Plus className="w-4 h-4" />
                Select {form.sourceType === 'grn' ? 'goods receiving notes' : 'purchase orders'}
              </button>
            )}
            {isManual && (editable || form.locationId) ? (
              <Row label="Receiving warehouse">
                {editable ? (
                  <select
                    value={form.locationId}
                    onChange={(e) => patch({ locationId: e.target.value })}
                    className={inputCls}
                  >
                    <option value="">Default warehouse</option>
                    {locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                        {loc.code ? ` (${loc.code})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  invoice?.location?.name || locations.find((l) => l.id === form.locationId)?.name || '—'
                )}
              </Row>
            ) : null}
            {isManual && editable ? (
              <p className="pb-2 text-[11px] text-gray-500">
                A manual invoice has no GRN, so the purchased quantities are added to this warehouse&apos;s stock
                when the invoice is posted.
              </p>
            ) : null}
          </Card>
        </div>

        <Card title="Invoice Details" icon={<FileText className="w-4 h-4 text-[#014582]" />}>
          <Row label="Supplier Invoice No.">
            {editable ? (
              <input
                className={inputCls}
                value={form.supplierInvoiceNo}
                onChange={(e) => patch({ supplierInvoiceNo: e.target.value })}
                placeholder="Number on the supplier's bill"
              />
            ) : (
              form.supplierInvoiceNo || '—'
            )}
          </Row>
          <Row label="Supplier Invoice Date">
            {editable ? (
              <input
                type="date"
                className={inputCls}
                value={form.supplierInvoiceDate}
                onChange={(e) => patch({ supplierInvoiceDate: e.target.value })}
              />
            ) : (
              formatDateLabel(form.supplierInvoiceDate)
            )}
          </Row>
          <Row label="Invoice Date">
            {editable ? (
              <input
                type="date"
                className={inputCls}
                value={form.invoiceDate}
                onChange={(e) => changeInvoiceDate(e.target.value)}
              />
            ) : (
              formatDateLabel(form.invoiceDate)
            )}
          </Row>
          <Row label="Due Date">
            {editable ? (
              <input
                type="date"
                className={inputCls}
                value={form.dueDate}
                onChange={(e) => patch({ dueDate: e.target.value })}
              />
            ) : (
              formatDateLabel(form.dueDate)
            )}
          </Row>
          <Row label="Currency">
            {editable ? (
              <select
                className={inputCls}
                value={form.currencyId}
                onChange={(e) => changeCurrency(e.target.value)}
              >
                <option value="">Select…</option>
                {currencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            ) : (
              currencyCode
            )}
          </Row>
          {isForeign && (
            <Row label="Exchange Rate">
              {editable ? (
                <input
                  type="number"
                  step="any"
                  min="0"
                  className={inputCls}
                  value={form.exchangeRate}
                  onChange={(e) => patch({ exchangeRate: e.target.value, exchangeRateDate: form.invoiceDate })}
                />
              ) : (
                `1 ${currencyCode} = ${form.exchangeRate} ${baseCurrency?.code || ''}`
              )}
            </Row>
          )}
          <Row label="Payment Terms">
            {editable ? (
              <select
                className={inputCls}
                value={form.paymentTerms}
                onChange={(e) => changePaymentTerms(e.target.value)}
              >
                {!PAYMENT_TERM_OPTIONS.some((o) => o.value === form.paymentTerms) && form.paymentTerms ? (
                  <option value={form.paymentTerms}>{form.paymentTerms}</option>
                ) : null}
                {PAYMENT_TERM_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.value}
                  </option>
                ))}
              </select>
            ) : (
              form.paymentTerms || '—'
            )}
          </Row>
          <Row label="Reference No.">
            {editable ? (
              <input
                className={inputCls}
                value={form.referenceNo}
                onChange={(e) => patch({ referenceNo: e.target.value })}
                placeholder="Internal or buyer reference"
              />
            ) : (
              form.referenceNo || '—'
            )}
          </Row>
          {!isManual && (editable || form.locationId) ? (
            <Row label="Warehouse">
              {editable ? (
                <select
                  className={inputCls}
                  value={form.locationId}
                  onChange={(e) => patch({ locationId: e.target.value })}
                >
                  <option value="">Same as source document</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.code ? ` (${loc.code})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                invoice?.location?.name || locations.find((l) => l.id === form.locationId)?.name || '—'
              )}
            </Row>
          ) : null}
          {!isCreate && invoice.createdAt ? (
            <Row label="Created">
              {formatDateLabel(invoice.createdAt)}
              {invoice.creator?.firstName ? ` · ${invoice.creator.firstName} ${invoice.creator.lastName || ''}` : ''}
            </Row>
          ) : null}
        </Card>
      </div>

      {/* ── Invoice lines ── */}
      <Card
        title="Invoice Lines"
        icon={<Package className="w-4 h-4 text-[#014582]" />}
        action={
          editable && isManual ? (
            <button
              type="button"
              onClick={() => setShowItemPicker(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#014582] text-white rounded-lg text-xs font-semibold hover:bg-[#01366a]"
            >
              <Plus className="w-3.5 h-3.5" /> Add items
            </button>
          ) : (
            <span className="text-xs text-gray-400">
              {form.lineDrafts.length} line{form.lineDrafts.length === 1 ? '' : 's'} · Qty {totalQty}
            </span>
          )
        }
      >
        {form.lineDrafts.length === 0 ? (
          <div className="py-10 text-center border-2 border-dashed border-gray-200 rounded-xl my-2">
            <Package className="w-9 h-9 mx-auto text-gray-300 mb-2" />
            <p className="text-sm font-medium text-gray-500">No items on this invoice yet</p>
            {isCreate && isManual ? (
              <button
                type="button"
                onClick={() => setShowItemPicker(true)}
                disabled={!form.manualSupplier}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 border border-[#014582] text-[#014582] rounded-lg text-sm font-semibold hover:bg-[#014582]/5 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Add items
              </button>
            ) : isCreate ? (
              <p className="text-xs text-gray-400 mt-1">Items load from the documents you link above.</p>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 md:-mx-5 px-4 md:px-5 pb-2">
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="bg-slate-100/80 text-gray-700 text-xs">
                  <th className="text-left font-semibold px-3 py-2.5 rounded-l-lg">Item</th>
                  <th className="text-right font-semibold px-3 py-2.5 w-24">Qty</th>
                  {hasUnits && <th className="text-center font-semibold px-3 py-2.5 w-16">Unit</th>}
                  <th className="text-right font-semibold px-3 py-2.5 w-32">Unit Price</th>
                  <th className="text-right font-semibold px-3 py-2.5 w-20">Disc %</th>
                  <th className="text-right font-semibold px-3 py-2.5 w-28">Tax</th>
                  <th className="text-right font-semibold px-3 py-2.5 w-32">Amount</th>
                  {editable && <th className="w-10 rounded-r-lg" />}
                </tr>
              </thead>
              <tbody>
                {form.lineDrafts.map((line, index) => (
                  <tr key={`${line.productId}-${index}`} className="border-b border-gray-100 last:border-b-0 align-top">
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-gray-900">{line.productName}</p>
                      <p className="text-[11px] text-gray-400 font-mono">{line.sku || '—'}</p>
                      {editable && isManual ? (
                        <input
                          className="mt-1 w-full max-w-xs px-2 py-1 border border-gray-200 rounded text-xs focus:outline-none focus:ring-2 focus:ring-[#014582]"
                          placeholder="Line note (optional)"
                          value={line.notes || ''}
                          onChange={(e) => updateLine(index, 'notes', e.target.value)}
                        />
                      ) : line.notes ? (
                        <p className="text-[11px] text-gray-500 italic">{line.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {editable ? (
                        <>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            max={line.maxQuantity}
                            value={line.quantity}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => {
                              const parsed = parseNumericDraftInput(e.target.value);
                              if (parsed !== null) updateLine(index, 'quantity', parsed);
                            }}
                            onBlur={() => normalizeLine(index, 'quantity')}
                            className={`${inputCls} text-right`}
                          />
                          {typeof line.maxQuantity === 'number' && (
                            <span className="block text-[10px] text-emerald-700 mt-0.5">Max {line.maxQuantity}</span>
                          )}
                        </>
                      ) : (
                        <span className="tabular-nums">{lineNumericValue(line.quantity)}</span>
                      )}
                    </td>
                    {hasUnits && <td className="px-3 py-2.5 text-center text-gray-600">{line.unit || '—'}</td>}
                    <td className="px-3 py-2.5 text-right">
                      {editable ? (
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitPrice}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const parsed = parseNumericDraftInput(e.target.value);
                            if (parsed !== null) updateLine(index, 'unitPrice', parsed);
                          }}
                          onBlur={() => normalizeLine(index, 'unitPrice')}
                          className={`${inputCls} text-right`}
                        />
                      ) : (
                        <span className="tabular-nums">
                          {lineNumericValue(line.unitPrice).toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {editable ? (
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={line.discount}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => {
                            const parsed = parseNumericDraftInput(e.target.value);
                            if (parsed !== null) updateLine(index, 'discount', parsed);
                          }}
                          onBlur={() => normalizeLine(index, 'discount')}
                          className={`${inputCls} text-right`}
                        />
                      ) : (
                        <span className="tabular-nums">{lineNumericValue(line.discount)}%</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {editable ? (
                        <TaxRateSelect
                          value={lineNumericValue(line.taxRate)}
                          onChange={(rate) => updateLine(index, 'taxRate', rate)}
                          className={inputCls}
                        />
                      ) : (
                        <span className="tabular-nums">{lineNumericValue(line.taxRate)}%</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {line.lineTotal.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    {editable && (
                      <td className="px-1 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(index)}
                          className="p-1.5 text-gray-300 hover:text-red-500"
                          title="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* ── Additional info  |  Totals ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-5 items-start">
        <Card title="Delivery, Notes & Terms" icon={<FileText className="w-4 h-4 text-[#014582]" />}>
          <Row label="Shipping Method">
            {editable ? (
              <>
                <input
                  list="pi-shipping-methods"
                  className={inputCls}
                  value={form.shippingMethod}
                  onChange={(e) => patch({ shippingMethod: e.target.value })}
                  placeholder="e.g. Courier"
                />
                <datalist id="pi-shipping-methods">
                  {SHIPPING_METHODS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </>
            ) : (
              form.shippingMethod || '—'
            )}
          </Row>
          <Row label="Delivery Terms">
            {editable ? (
              <>
                <input
                  list="pi-delivery-terms"
                  className={inputCls}
                  value={form.deliveryTerms}
                  onChange={(e) => patch({ deliveryTerms: e.target.value })}
                  placeholder="e.g. Free on Board (FOB)"
                />
                <datalist id="pi-delivery-terms">
                  {DELIVERY_TERMS.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </>
            ) : (
              form.deliveryTerms || '—'
            )}
          </Row>
          <Row label="Billing Address" top>
            {editable ? (
              <textarea
                rows={2}
                className={inputCls}
                value={form.billingAddress}
                onChange={(e) => patch({ billingAddress: e.target.value })}
                placeholder="Company billing address"
              />
            ) : (
              form.billingAddress || '—'
            )}
          </Row>
          <Row label="Delivery Address" top>
            {editable ? (
              <textarea
                rows={2}
                className={inputCls}
                value={form.deliveryAddress}
                onChange={(e) => patch({ deliveryAddress: e.target.value })}
                placeholder="Where the goods are delivered"
              />
            ) : (
              form.deliveryAddress || '—'
            )}
          </Row>
          <Row label="Notes" top>
            {editable ? (
              <textarea
                rows={2}
                className={inputCls}
                value={form.notes}
                onChange={(e) => patch({ notes: e.target.value })}
                placeholder="Printed on the invoice"
              />
            ) : (
              <span className="whitespace-pre-line">{form.notes || '—'}</span>
            )}
          </Row>
          <Row label="Terms & Conditions" top>
            {editable ? (
              <textarea
                rows={3}
                className={inputCls}
                value={form.termsConditions}
                onChange={(e) => patch({ termsConditions: e.target.value })}
                placeholder="Warranty, return policy, payment instructions…"
              />
            ) : (
              <span className="whitespace-pre-line">{form.termsConditions || '—'}</span>
            )}
          </Row>
          <Row label="Internal Notes" top>
            {editable ? (
              <textarea
                rows={2}
                className={inputCls}
                value={form.internalNotes}
                onChange={(e) => patch({ internalNotes: e.target.value })}
                placeholder="Only visible to your team — not printed"
              />
            ) : (
              <span className="whitespace-pre-line text-amber-800">{form.internalNotes || '—'}</span>
            )}
          </Row>

          {isCreate && showInstallmentPurchaseUi && (
            <div className="my-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3 space-y-3">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
                <input
                  type="checkbox"
                  className="rounded border-gray-300"
                  checked={form.isInstallmentPurchase}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      isInstallmentPurchase: e.target.checked,
                      paymentTerms: e.target.checked ? 'Installment' : prev.paymentTerms,
                    }))
                  }
                />
                Installment-based supplier payment plan
              </label>
              {form.isInstallmentPurchase && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Advance / down payment</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.downPaymentAmount}
                      onChange={(e) => patch({ downPaymentAmount: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Installments</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={form.installmentCount}
                      onChange={(e) => patch({ installmentCount: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Frequency</label>
                    <select
                      value={form.installmentFrequency}
                      onChange={(e) => patch({ installmentFrequency: e.target.value })}
                      className={inputCls}
                    >
                      <option value="weekly">Weekly</option>
                      <option value="biweekly">Bi-weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>

        <div className="space-y-4 md:space-y-5">
          <Card title="Totals" icon={<Banknote className="w-4 h-4 text-[#014582]" />}>
            <div className="py-1">
              <div className="flex justify-between py-2 text-sm">
                <span className="text-gray-600">Subtotal</span>
                <span className="font-medium tabular-nums">{plainMoney(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between py-2 text-sm">
                  <span className="text-gray-600">Discount</span>
                  <span className="font-medium tabular-nums text-red-600">-{plainMoney(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between py-2 text-sm">
                <span className="text-gray-600">{taxLabel}</span>
                <span className="font-medium tabular-nums">{plainMoney(totals.tax)}</span>
              </div>

              {editable ? (
                <>
                  <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="text-gray-600">Shipping / Freight</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.shippingCharges}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => patch({ shippingCharges: e.target.value })}
                      placeholder="0.00"
                      className={`${inputCls} !w-36 text-right`}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="text-gray-600">Other Charges</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={form.otherCharges}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => patch({ otherCharges: e.target.value })}
                      placeholder="0.00"
                      className={`${inputCls} !w-36 text-right`}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <span className="text-gray-600">Round Off (+ / −)</span>
                    <input
                      type="number"
                      step="0.01"
                      value={form.roundOff}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => patch({ roundOff: e.target.value })}
                      placeholder="0.00"
                      className={`${inputCls} !w-36 text-right`}
                    />
                  </div>
                </>
              ) : (
                <>
                  {totals.shipping > 0 && (
                    <div className="flex justify-between py-2 text-sm">
                      <span className="text-gray-600">Shipping / Freight</span>
                      <span className="font-medium tabular-nums">{plainMoney(totals.shipping)}</span>
                    </div>
                  )}
                  {totals.other > 0 && (
                    <div className="flex justify-between py-2 text-sm">
                      <span className="text-gray-600">Other Charges</span>
                      <span className="font-medium tabular-nums">{plainMoney(totals.other)}</span>
                    </div>
                  )}
                  {totals.roundOff !== 0 && (
                    <div className="flex justify-between py-2 text-sm">
                      <span className="text-gray-600">Round Off</span>
                      <span className="font-medium tabular-nums">
                        {totals.roundOff > 0 ? '+' : '-'}
                        {plainMoney(Math.abs(totals.roundOff))}
                      </span>
                    </div>
                  )}
                </>
              )}

              <div className="mt-2 flex items-center justify-between rounded-lg bg-teal-50 border border-teal-100 px-4 py-3">
                <span className="font-bold text-gray-900">Invoice Total</span>
                <span className="text-lg md:text-xl font-bold text-gray-900 tabular-nums">
                  {money(totals.grand)}
                </span>
              </div>

              {isForeign && (
                <div className="flex justify-between py-2 mt-1 text-sm">
                  <span className="text-gray-600">
                    Local total ({baseCurrency?.code}) @ {form.exchangeRate}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {baseMoney(
                      !isCreate && !editing && invoice?.baseAmount != null
                        ? Number(invoice.baseAmount)
                        : computeBaseAmount(totals.grand, form.exchangeRate)
                    )}
                  </span>
                </div>
              )}

              {!isCreate && !editing && !isDraftInvoice && (
                <div className="mt-1 border-t border-gray-100 pt-1">
                  <div className="flex justify-between py-2 text-sm">
                    <span className="text-gray-600">Paid</span>
                    <span className="font-medium tabular-nums text-green-600">{plainMoney(invoice.paidAmount)}</span>
                  </div>
                  <div className="flex justify-between py-2 text-sm">
                    <span className="font-semibold text-gray-800">Outstanding</span>
                    <span
                      className={`font-bold tabular-nums ${invoice.isOverdue ? 'text-red-600' : 'text-orange-600'}`}
                    >
                      {plainMoney(invoice.outstanding)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </Card>

          {!isCreate && invoice.isInstallmentPurchase && (
            <InstallmentSchedulePanel
              isInstallment
              downPaymentAmount={invoice.downPaymentAmount}
              installmentCount={invoice.installmentCount}
              installmentFrequency={invoice.installmentFrequency}
              installmentAmount={invoice.installmentAmount}
              lines={invoice.installmentSchedules || []}
              invoiceOutstanding={invoice.outstanding}
              formatCurrency={(n: number) => money(n)}
              scheduleHref={`/purchases/installments/${encodeURIComponent(invoice.id)}`}
              collectHref={
                invoice.outstanding > 0 && invoice.invoiceStatus !== 'Cancelled'
                  ? `/purchases/installments/${encodeURIComponent(invoice.id)}/pay`
                  : undefined
              }
              collectLabel="Pay installment"
              side="purchase"
            />
          )}
        </div>
      </div>

      {/* ── Bottom action bar for long forms ── */}
      {(isCreate || (editing && isDraftInvoice)) && (
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {isCreate ? (
            <Link href="/purchases/invoices" className={outlineBtn}>
              Cancel
            </Link>
          ) : null}
          {!isCreate && (
            <button
              type="button"
              onClick={() => saveExisting(false)}
              disabled={busy}
              className={outlineBtn}
            >
              <Save className="w-4 h-4" /> Save Changes
            </button>
          )}
          <button
            type="button"
            onClick={() => (isCreate ? saveNew(true) : saveExisting(true))}
            disabled={busy}
            className={primaryBtn}
          >
            <Check className="w-4 h-4" /> Post Invoice
          </button>
        </div>
      )}

      {/* ── Modals ── */}
      <SupplierPickerModal
        open={showSupplierPicker}
        onClose={() => setShowSupplierPicker(false)}
        onSelect={selectManualSupplier}
        selectedId={form.manualSupplier?.id}
      />
      <InvoiceItemPickerModal
        open={showItemPicker}
        onClose={() => setShowItemPicker(false)}
        onConfirm={addProducts}
        excludeProductIds={form.lineDrafts.map((l) => l.productId)}
        supplierId={form.manualSupplier?.id}
      />
      {!isManual && (
        <InvoiceSourcePickerModal
          open={showSourcePicker}
          sourceType={form.sourceType === 'po' ? 'po' : 'grn'}
          selectedIds={form.selectedSources.map((s) => s.id)}
          lockedSupplierId={form.selectedSources[0]?.supplierId}
          onToggle={toggleSource}
          onClose={() => setShowSourcePicker(false)}
          formatCurrency={money}
          formatDate={formatDateLabel}
        />
      )}

      {showPaymentModal && invoice && (
        <CreatePaymentFromInvoiceModal
          invoice={invoice}
          onClose={() => setShowPaymentModal(false)}
          onCreated={() => {
            setShowPaymentModal(false);
            void loadInvoice();
          }}
          formatCurrency={money}
        />
      )}

      {showPostConfirm && (
        <ConfirmationModal
          title="Post Purchase Invoice"
          message="Posting records the journal entry and the supplier payable (and adds stock for manual invoices). A posted invoice can no longer be edited."
          confirmLabel="Post Invoice"
          confirmColor="bg-teal-700 hover:bg-teal-800"
          onConfirm={postExisting}
          onCancel={() => setShowPostConfirm(false)}
          loading={submitting === 'post'}
        />
      )}

      {showCancelConfirm && (
        <ConfirmationModal
          title="Cancel Purchase Invoice"
          message="Are you sure you want to cancel this purchase invoice? This action cannot be undone."
          confirmLabel="Cancel Invoice"
          onConfirm={cancelExisting}
          onCancel={() => {
            setShowCancelConfirm(false);
            setCancelReason('');
          }}
          loading={submitting === 'action'}
          extraContent={
            <div className="mt-4">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Reason (Optional)</label>
              <input
                type="text"
                placeholder="Enter reason for cancellation"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none"
              />
            </div>
          }
        />
      )}

      {showDeleteConfirm && (
        <ConfirmationModal
          title="Delete Purchase Invoice"
          message="Are you sure you want to delete this draft purchase invoice? This action cannot be undone."
          confirmLabel="Delete"
          onConfirm={deleteExisting}
          onCancel={() => setShowDeleteConfirm(false)}
          loading={submitting === 'action'}
        />
      )}
    </div>
  );
}

'use client';

export const dynamic = 'force-dynamic';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
  ArrowLeft, Search, Package, Truck, Receipt, PenLine, User, FileText,
  CheckCircle, Loader2, X, ChevronLeft, ChevronRight, AlertCircle, Plus, ChevronDown
} from 'lucide-react';
import { SalesNumberInput } from '@/components/sales/sales-number-input';
import { useCurrency } from '@/lib/currency-context';
import { useCompanyBusinessConfig } from '@/lib/company-business-config';
import { INSTALLMENT_FREQUENCIES } from '@/lib/business-options';
import { browserCompanyAuthHeaders } from '@/lib/company-api-headers';
import { ProductPicker, type PickedProduct } from '@/manufacturing/_components/ProductPicker';
import { customerService } from '@/api/customer/route';
import { CustomerFormModal } from '@/components/customers/CustomerFormModal';
import { CustomerPickerModal } from '@/components/customers/CustomerPickerModal';
import { QuickAddProductModal } from '@/components/products/QuickAddProductModal';
import { getProductId, type Product } from '@/api/product/route';
import {
  PAYMENT_TERM_OPTIONS,
  SHIPPING_METHODS,
  DELIVERY_TERMS,
  toAmount,
  addDaysToDate,
  asText,
  formatAddressText,
} from '@/components/sales-invoices/sales-invoice-shared';

interface SourceItem {
  id?: string;
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalPrice?: number;
  discount?: number;
  taxRate?: number;
}

interface SourceDocument {
  id: string;
  docNumber: string;
  type: 'order' | 'delivery';
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerId?: string;
  date: string;
  status: string;
  locationId?: string;
  items: SourceItem[];
}

interface LineDraft {
  sourceId: string;
  sourceType: 'order' | 'delivery' | 'manual';
  docNumber: string;
  orderId?: string;
  deliveryId?: string;
  productId: string;
  productName: string;
  sku: string;
  maxQuantity: number;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  selected: boolean;
}

interface ManualCustomer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  billingAddress?: string;
  shippingAddress?: string;
}

function mapInvoiceSourceRow(r: any, type: 'order' | 'delivery'): SourceDocument {
  return {
    id: r.id,
    docNumber: r.orderNumber || r.deliveryNumber || r.salesOrderNumber || r.id,
    type,
    customerName: r.customerName || r.customer?.name || 'Unknown Customer',
    customerEmail: r.customerEmail || r.customer?.email,
    customerPhone: r.customerPhone || r.customer?.phone,
    customerId: r.customerId || r.customer?.id,
    date: r.orderDate || r.deliveryDate || r.createdAt,
    status: r.orderStatus || r.deliveryStatus || 'Pending',
    locationId: r.locationId,
    items: (r.items || []).map((item: any) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName || item.product?.name || 'Product',
      sku: item.sku || item.product?.sku || '',
      quantity:
        item.remainingQuantity ??
        item.maxQuantity ??
        item.quantity ??
        item.deliveredQuantity ??
        item.orderedQuantity ??
        1,
      unitPrice:
        item.unitPrice !== undefined && item.unitPrice !== null
          ? Number(item.unitPrice)
          : item.price || item.product?.sellingPrice || 0,
      discount: Number(item.discount || 0),
      taxRate: Number(item.taxRate || 0),
      orderedQuantity: item.orderedQuantity,
      deliveredQuantity: item.deliveredQuantity,
      invoicedQuantity: item.invoicedQuantity,
      remainingQuantity: item.remainingQuantity,
    })),
  };
}

function CreateInvoicePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const routedSource = searchParams.get('source');
  const routedOrderId = searchParams.get('orderId') || '';
  const routedOrder = searchParams.get('order') || '';
  const routedDeliveryId = searchParams.get('deliveryId') || '';
  const routedDelivery = searchParams.get('delivery') || '';
  const { formatAmount, symbol: currencySymbol } = useCurrency();

  const initialTab: 'orders' | 'deliveries' | 'manual' =
    routedSource === 'delivery' || routedDeliveryId || routedDelivery
      ? 'deliveries'
      : routedSource === 'manual'
        ? 'manual'
        : 'orders';

  // Tab: orders vs deliveries vs manual
  const [sourceTab, setSourceTab] = useState<'orders' | 'deliveries' | 'manual'>(initialTab);
  const isManual = sourceTab === 'manual';
  const hideSourcePicker = routedSource === 'manual';
  const [sourcePrefillDone, setSourcePrefillDone] = useState(false);

  // Sources list state
  const [availableDocs, setAvailableDocs] = useState<SourceDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);

  // Selected Documents & Line items
  const [selectedDocs, setSelectedDocs] = useState<SourceDocument[]>([]);
  const [lineDrafts, setLineDrafts] = useState<LineDraft[]>([]);

  // Manual customer + product picker
  const [manualCustomer, setManualCustomer] = useState<ManualCustomer | null>(null);
  const [showCustomerPicker, setShowCustomerPicker] = useState(false);
  const [showAddCustomerModal, setShowAddCustomerModal] = useState(false);
  const [savingCustomer, setSavingCustomer] = useState(false);
  const [showAddProductModal, setShowAddProductModal] = useState(false);

  // Invoice header form fields
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [shippingMethod, setShippingMethod] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [billingAddress, setBillingAddress] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>('');
  const [termsConditions, setTermsConditions] = useState<string>('');
  const [internalNotes, setInternalNotes] = useState<string>('');
  const [shippingCharges, setShippingCharges] = useState('');
  const [otherCharges, setOtherCharges] = useState('');
  const [roundOff, setRoundOff] = useState('');
  const [isInstallmentSale, setIsInstallmentSale] = useState(false);
  const [downPaymentAmount, setDownPaymentAmount] = useState('');
  const [installmentCount, setInstallmentCount] = useState('6');
  const [installmentFrequency, setInstallmentFrequency] = useState('monthly');

  const { showInstallmentSalesUi, allowStandardSales } = useCompanyBusinessConfig();

  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Set default due date (30 days from today)
  useEffect(() => {
    const today = new Date();
    today.setDate(today.getDate() + 30);
    setDueDate(today.toISOString().split('T')[0]);
  }, []);

  // Fetch available orders or deliveries for invoicing
  const fetchAvailableDocs = useCallback(async () => {
    if (sourceTab === 'manual') {
      setAvailableDocs([]);
      setIsLoadingDocs(false);
      return;
    }
    setIsLoadingDocs(true);
    setFormError('');
    try {
      const token = localStorage.getItem('auth_token');
      const headers: HeadersInit = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const endpoint = sourceTab === 'orders'
        ? '/api/sales-invoices/available-orders'
        : '/api/sales-invoices/available-deliveries';

      const params = new URLSearchParams({
        page: currentPage.toString(),
        limit: '10',
      });
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const response = await fetch(`${endpoint}?${params.toString()}`, { headers });
      const result = await response.json();

      if (result.success) {
        const rows = Array.isArray(result.data) ? result.data : [];
        const type = sourceTab === 'orders' ? 'order' : 'delivery';
        const formatted: SourceDocument[] = rows.map((r: any) => mapInvoiceSourceRow(r, type));

        setAvailableDocs(formatted);
        const pag = result.pagination;
        if (pag) {
          setTotalPages(pag.pages || 1);
          setTotalRecords(pag.total || 0);
          setHasNext(Boolean(pag.hasNext));
          setHasPrev(Boolean(pag.hasPrev));
        }
      } else {
        setAvailableDocs([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch available documents for invoicing:', err);
      setAvailableDocs([]);
    } finally {
      setIsLoadingDocs(false);
    }
  }, [sourceTab, currentPage, searchQuery]);

  useEffect(() => {
    fetchAvailableDocs();
  }, [fetchAvailableDocs]);

  // Tab or Search change
  const handleTabChange = (tab: 'orders' | 'deliveries' | 'manual') => {
    setSourceTab(tab);
    setCurrentPage(1);
    setSelectedDocs([]);
    setLineDrafts([]);
    setFormError('');
    if (tab !== 'manual') {
      setManualCustomer(null);
    }
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    setCurrentPage(1);
  };

  const selectManualCustomer = (c: any) => {
    if (!c) {
      setManualCustomer(null);
      return;
    }
    // Only real address fields — never preferences / CRM metadata JSON
    const addr =
      formatAddressText(c.billingAddress) ||
      formatAddressText(c.address) ||
      '';
    const ship = formatAddressText(c.shippingAddress) || addr;
    const id = String(c.id || c._id || '');
    setManualCustomer({
      id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      billingAddress: addr,
      shippingAddress: ship,
    });
    setBillingAddress(addr);
    setShippingAddress(ship);
  };

  const addManualProducts = (products: PickedProduct[]) => {
    if (!products?.length) return;
    setLineDrafts((prev) => {
      const next = [...prev];
      for (const p of products) {
        if (next.some((l) => l.productId === p.id && l.sourceType === 'manual')) continue;
        next.push({
          sourceId: 'manual',
          sourceType: 'manual',
          docNumber: 'Manual',
          productId: p.id,
          productName: p.name,
          sku: p.sku || '',
          maxQuantity: 999999,
          quantity: 1,
          unitPrice: Number(p.sellingPrice ?? 0) || 0,
          discount: 0,
          taxRate: 0,
          selected: true,
        });
      }
      return next;
    });
  };

  const addCreatedProductToInvoice = (product: Product) => {
    const id = getProductId(product);
    if (!id) return;
    addManualProducts([
      {
        id,
        name: product.name,
        sku: product.sku,
        currentStock: Number(product.currentStock || 0),
        sellingPrice: Number(product.sellingPrice || 0),
        costPrice: Number(product.costPrice || 0),
      },
    ]);
    setShowAddProductModal(false);
  };

  const buildLineDraftsForDoc = (doc: SourceDocument): LineDraft[] =>
    doc.items
      .map((item) => {
        const qty = Number(
          (item as any).remainingQuantity ??
            (item as any).maxQuantity ??
            item.quantity ??
            1
        );
        return {
          sourceId: doc.id,
          sourceType: doc.type,
          docNumber: doc.docNumber,
          orderId: doc.type === 'order' ? doc.id : undefined,
          deliveryId: doc.type === 'delivery' ? doc.id : undefined,
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          maxQuantity: qty,
          quantity: qty,
          unitPrice: item.unitPrice || 0,
          discount: item.discount || 0,
          taxRate: item.taxRate || 0,
          selected: qty > 0,
        };
      })
      .filter((d) => d.maxQuantity > 0);

  const applySelectedDoc = useCallback((doc: SourceDocument) => {
    setSelectedDocs([doc]);
    setFormError('');
    setLineDrafts(buildLineDraftsForDoc(doc));
  }, []);

  // Prefill from Sales Order / Delivery "Create Invoice"
  useEffect(() => {
    if (sourcePrefillDone) return;
    const isOrderPrefill = Boolean(routedOrderId || routedOrder);
    const isDeliveryPrefill = Boolean(routedDeliveryId || routedDelivery);
    if (!isOrderPrefill && !isDeliveryPrefill) {
      setSourcePrefillDone(true);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const token = localStorage.getItem('auth_token');
        const headers: HeadersInit = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const type: 'order' | 'delivery' = isDeliveryPrefill ? 'delivery' : 'order';
        const searchKey = isDeliveryPrefill
          ? routedDelivery || routedDeliveryId
          : routedOrder || routedOrderId;
        const sourceId = isDeliveryPrefill ? routedDeliveryId : routedOrderId;
        const endpoint =
          type === 'order'
            ? '/api/sales-invoices/available-orders'
            : '/api/sales-invoices/available-deliveries';

        const params = new URLSearchParams({ page: '1', limit: '30', search: searchKey });
        const response = await fetch(`${endpoint}?${params.toString()}`, { headers });
        const result = await response.json();
        if (cancelled) return;

        const rows = Array.isArray(result.data) ? result.data : [];
        const formatted = rows.map((r: any) => mapInvoiceSourceRow(r, type));
        const match =
          formatted.find((row) => row.id === sourceId) ||
          formatted.find((row) => row.docNumber === searchKey) ||
          formatted[0] ||
          null;

        if (!match) {
          setFormError(
            type === 'order'
              ? 'This sales order is not available for invoicing (already invoiced or not eligible).'
              : 'This delivery is not available for invoicing.'
          );
          setSourcePrefillDone(true);
          return;
        }

        setSourceTab(type === 'order' ? 'orders' : 'deliveries');
        setAvailableDocs(formatted);
        setSearchQuery(match.docNumber || searchKey);
        applySelectedDoc(match);
      } catch (err: any) {
        if (!cancelled) {
          setFormError(err?.message || 'Failed to load source document for invoice');
        }
      } finally {
        if (!cancelled) setSourcePrefillDone(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    sourcePrefillDone,
    routedOrderId,
    routedOrder,
    routedDeliveryId,
    routedDelivery,
    applySelectedDoc,
  ]);

  // Toggle selection of a source document (Order or Delivery)
  const handleToggleSelectDoc = (doc: SourceDocument) => {
    const isAlreadySelected = selectedDocs.some((d) => d.id === doc.id);

    if (isAlreadySelected) {
      // Deselect doc
      const updatedDocs = selectedDocs.filter((d) => d.id !== doc.id);
      setSelectedDocs(updatedDocs);
      setLineDrafts((prev) => prev.filter((item) => item.sourceId !== doc.id));
      setFormError('');
      return;
    }

    // Validate same customer constraint
    if (selectedDocs.length > 0) {
      const primaryCustomer = (selectedDocs[0].customerName || '').toLowerCase().trim();
      const newCustomer = (doc.customerName || '').toLowerCase().trim();

      if (primaryCustomer !== newCustomer) {
        setFormError(
          `⚠️ All selected documents must belong to the same customer. Selected document(s) are for "${selectedDocs[0].customerName}", but "${doc.docNumber}" is for "${doc.customerName}".`
        );
        return;
      }
    }

    // Select doc and build line drafts
    setSelectedDocs((prev) => [...prev, doc]);
    setFormError('');
    setLineDrafts((prev) => [...prev, ...buildLineDraftsForDoc(doc)]);
  };

  // Handle line draft changes
  const handleItemSelectToggle = (index: number, selected: boolean) => {
    setLineDrafts((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], selected };
      return updated;
    });
  };

  const handleUpdateItemField = (index: number, field: keyof LineDraft, value: any) => {
    setLineDrafts((prev) => {
      const updated = [...prev];
      let nextVal = value;
      if (field === 'quantity') {
        const max = Number(updated[index]?.maxQuantity) || 0;
        const n = Number(value);
        nextVal = Number.isFinite(n) ? Math.max(0, Math.min(n, max)) : 0;
      }
      updated[index] = { ...updated[index], [field]: nextVal };
      return updated;
    });
  };

  // Calculate totals
  const activeItems = lineDrafts.filter((l) => l.selected);

  const subtotal = activeItems.reduce((sum, l) => sum + l.quantity * l.unitPrice, 0);
  const totalDiscount = activeItems.reduce(
    (sum, l) => sum + (l.quantity * l.unitPrice * (l.discount || 0)) / 100,
    0
  );
  const taxableTotal = subtotal - totalDiscount;
  const totalTax = activeItems.reduce(
    (sum, l) =>
      sum + ((l.quantity * l.unitPrice * (1 - (l.discount || 0) / 100)) * (l.taxRate || 0)) / 100,
    0
  );
  const shippingAmt = Math.max(0, toAmount(shippingCharges));
  const otherAmt = Math.max(0, toAmount(otherCharges));
  const roundOffAmt = toAmount(roundOff);
  const grandTotal = taxableTotal + totalTax + shippingAmt + otherAmt + roundOffAmt;

  const furtherDetailsPayload = () => ({
    referenceNo: asText(referenceNo) || null,
    shippingMethod: asText(shippingMethod) || null,
    deliveryTerms: asText(deliveryTerms) || null,
    billingAddress: formatAddressText(billingAddress) || asText(billingAddress) || null,
    shippingAddress: formatAddressText(shippingAddress) || asText(shippingAddress) || null,
    termsConditions: asText(termsConditions) || null,
    internalNotes: asText(internalNotes) || null,
    shippingCharges: shippingAmt,
    otherCharges: otherAmt,
    roundOff: roundOffAmt,
    notes: asText(notes) || null,
  });

  // Submit invoice creation
  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (isManual) {
      if (!manualCustomer?.id) {
        setFormError('⚠️ Please select a customer for the manual invoice.');
        return;
      }
    } else if (selectedDocs.length === 0) {
      setFormError('⚠️ Please select at least one Sales Order or Delivery from the list.');
      return;
    }

    if (activeItems.length === 0) {
      setFormError('⚠️ Please select at least one item to include in the invoice.');
      return;
    }

    if (!isManual) {
      const overMax = activeItems.find((l) => Number(l.quantity) > Number(l.maxQuantity));
      if (overMax) {
        setFormError(
          `⚠️ Quantity for ${overMax.productName} exceeds remaining to invoice (${overMax.maxQuantity}).`
        );
        return;
      }
    }

    try {
      setIsSubmitting(true);
      const headers = browserCompanyAuthHeaders();

      if (isInstallmentSale) {
        const count = parseInt(installmentCount, 10);
        if (!count || count < 1) {
          setFormError('⚠️ Installment count must be at least 1.');
          setIsSubmitting(false);
          return;
        }
      }

      const extras = furtherDetailsPayload();
      const installmentFields = isInstallmentSale
        ? {
            isInstallmentSale: true,
            downPaymentAmount: Number(downPaymentAmount) || 0,
            installmentCount: parseInt(installmentCount, 10),
            installmentFrequency,
          }
        : {};

      let response: Response;
      if (isManual) {
        response = await fetch('/api/sales-invoices', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            customerId: manualCustomer!.id,
            customerName: manualCustomer!.name,
            customerEmail: manualCustomer!.email,
            customerPhone: manualCustomer!.phone,
            dueDate,
            paymentTerms,
            ...extras,
            ...installmentFields,
            items: activeItems.map((l) => ({
              productId: l.productId,
              productName: l.productName,
              sku: l.sku,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discount: l.discount,
              taxRate: l.taxRate,
            })),
          }),
        });
      } else {
        const orderIds = selectedDocs.filter((d) => d.type === 'order').map((d) => d.id);
        const deliveryIds = selectedDocs.filter((d) => d.type === 'delivery').map((d) => d.id);
        response = await fetch('/api/sales-invoices/create-multi', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            orderIds,
            deliveryIds,
            dueDate,
            paymentTerms,
            locationId: selectedDocs[0]?.locationId || undefined,
            ...extras,
            ...installmentFields,
            items: activeItems.map((l) => ({
              orderId: l.orderId,
              deliveryId: l.deliveryId,
              productId: l.productId,
              productName: l.productName,
              sku: l.sku,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discount: l.discount,
              taxRate: l.taxRate,
            })),
          }),
        });
      }

      const result = await response.json();

      if (result.success) {
        setSelectedDocs([]);
        setLineDrafts([]);
        setManualCustomer(null);
        setNotes('');
        setReferenceNo('');
        setShippingMethod('');
        setDeliveryTerms('');
        setBillingAddress('');
        setShippingAddress('');
        setTermsConditions('');
        setInternalNotes('');
        setShippingCharges('');
        setOtherCharges('');
        setRoundOff('');
        setIsInstallmentSale(false);
        setDownPaymentAmount('');
        setFormError('');
        router.push('/sales/invoices');
      } else {
        setFormError(result.message || 'Failed to create sales invoice');
      }
    } catch (err: any) {
      console.error('Create invoice error:', err);
      setFormError(err.message || 'An error occurred while creating sales invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            onClick={() => router.push('/sales/invoices')}
            className="flex items-center gap-1 text-sm font-medium text-gray-500 hover:text-[#014582] transition-colors mb-1"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Invoices
          </button>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Receipt className="w-7 h-7 text-[#014582]" /> Create Sales Invoice
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            {hideSourcePicker
              ? 'Choose a customer, add products, then set shipping, charges and terms.'
              : 'Create from sales orders, deliveries, or manually — with shipping, charges and terms like purchase invoices.'}
          </p>
        </div>

      </div>

      {formError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 flex items-center gap-3 text-sm">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* ── STEP 1: SOURCE DOCUMENTS SELECTION (ORDERS / DELIVERIES / MANUAL) ─────────── */}
      {!hideSourcePicker && (
      <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Source Selector Tabs */}
          <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => handleTabChange('orders')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-all ${
                sourceTab === 'orders'
                  ? 'bg-white text-[#014582] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Package className="w-4 h-4" /> Sales Orders
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('deliveries')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-all ${
                sourceTab === 'deliveries'
                  ? 'bg-white text-[#014582] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Truck className="w-4 h-4" /> Sales Deliveries
            </button>
            <button
              type="button"
              onClick={() => handleTabChange('manual')}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-bold transition-all ${
                sourceTab === 'manual'
                  ? 'bg-white text-[#014582] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <PenLine className="w-4 h-4" /> Manual
            </button>
          </div>

          {/* Search Bar */}
          {!isManual && (
          <div className="w-full sm:w-80 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder={`Search ${sourceTab}...`}
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#014582] focus:border-transparent"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => handleSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          )}
        </div>

        {isManual && (
          <p className="text-xs text-gray-500">
            No sales order or delivery is required. Choose a customer on the invoice form, or add a new one.
          </p>
        )}

        {/* Source Documents Table */}
        {!isManual && isLoadingDocs ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-[#014582]" />
            <span className="ml-3 text-sm text-gray-500 font-medium">
              Loading available {sourceTab}...
            </span>
          </div>
        ) : !isManual && availableDocs.length > 0 ? (
          <div className="border border-gray-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-gray-50 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-center w-16">Select</th>
                  <th className="px-4 py-3">{sourceTab === 'orders' ? 'Order #' : 'Delivery #'}</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Items</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {availableDocs.map((doc) => {
                  const isSelected = selectedDocs.some((d) => d.id === doc.id);
                  const isDifferentCustomer =
                    selectedDocs.length > 0 &&
                    selectedDocs[0].customerName.toLowerCase().trim() !==
                      doc.customerName.toLowerCase().trim();

                  return (
                    <tr
                      key={doc.id}
                      onClick={() => handleToggleSelectDoc(doc)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-sky-50/80 font-medium'
                          : isDifferentCustomer
                          ? 'hover:bg-amber-50/40 opacity-75'
                          : 'hover:bg-gray-50'
                      }`}
                    >
                      <td className="px-4 py-3 text-center" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectDoc(doc)}
                          className="w-4 h-4 text-[#014582] rounded border-gray-300 focus:ring-[#014582]"
                        />
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#014582]">{doc.docNumber}</td>
                      <td className="px-4 py-3 text-gray-900">
                        {doc.customerName}
                        {doc.customerPhone && (
                          <span className="block text-xs text-gray-400">{doc.customerPhone}</span>
                        )}
                        {isDifferentCustomer && (
                          <span className="text-[10px] text-amber-700 font-semibold block">
                            Different customer
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-600">
                        {doc.date ? new Date(doc.date).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2.5 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-700">
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium text-gray-800">
                        {doc.items.length} item(s)
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : !isManual ? (
          <div className="p-8 border-2 border-dashed border-gray-200 rounded-xl text-center space-y-2">
            <Package className="w-8 h-8 text-gray-400 mx-auto opacity-50" />
            <p className="text-sm font-semibold text-gray-700">
              No available {sourceTab} found for invoicing
            </p>
            <p className="text-xs text-gray-400">
              {searchQuery
                ? `No ${sourceTab} match "${searchQuery}"`
                : `All ${sourceTab} for this location are either fully invoiced or completed.`}
            </p>
          </div>
        ) : null}

        {/* Pagination Controls */}
        {!isManual && totalPages > 1 && (
          <div className="flex items-center justify-between pt-2">
            <p className="text-xs text-gray-500">
              Showing {availableDocs.length} of {totalRecords} records
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={!hasPrev || isLoadingDocs}
                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium hover:bg-gray-50 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <span className="text-xs font-semibold text-gray-700 px-2">
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={!hasNext || isLoadingDocs}
                className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-medium hover:bg-gray-50 disabled:opacity-40 transition-colors"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
      )}

      {/* ── STEP 2: SELECTED DOCUMENTS SUMMARY & INVOICE ITEMS FORM ────────── */}
      {(selectedDocs.length > 0 || isManual) && (
        <form onSubmit={handleSubmitInvoice} className="space-y-6">
          {/* Selected Docs Banner */}
          {!isManual ? (
          <div className="bg-[#014582]/10 border border-[#014582]/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle className="w-5 h-5 text-[#014582]" />
                <h3 className="font-bold text-gray-900">
                  Selected Documents ({selectedDocs.length}):{' '}
                  <span className="text-[#014582]">
                    {selectedDocs.map((d) => d.docNumber).join(', ')}
                  </span>
                </h3>
              </div>
              <p className="text-xs text-gray-600 mt-0.5">
                Customer: <strong>{selectedDocs[0].customerName}</strong>
                {selectedDocs[0].customerEmail && ` • Email: ${selectedDocs[0].customerEmail}`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedDocs([]);
                setLineDrafts([]);
                setFormError('');
              }}
              className="text-xs text-red-600 hover:text-red-800 font-semibold px-3 py-1.5 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
            >
              Deselect All Documents
            </button>
          </div>
          ) : (
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2">
              <User className="w-5 h-5 text-[#014582]" />
              <h3 className="font-bold text-gray-900">Customer</h3>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setShowCustomerPicker(true)}
                className="flex-1 flex items-center gap-2 px-3 py-2.5 border border-gray-300 rounded-lg text-sm bg-white hover:border-[#014582] hover:bg-blue-50 transition-all text-left focus:outline-none focus:ring-2 focus:ring-[#014582]"
              >
                <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <span className={`flex-1 truncate ${manualCustomer ? 'text-gray-900 font-medium' : 'text-gray-400'}`}>
                  {manualCustomer
                    ? `${manualCustomer.name}${manualCustomer.phone ? ` · ${manualCustomer.phone}` : ''}`
                    : 'Search and select customer…'}
                </span>
                <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" />
              </button>
              {manualCustomer && (
                <button
                  type="button"
                  onClick={() => setManualCustomer(null)}
                  className="inline-flex items-center justify-center px-3 py-2.5 border border-gray-200 rounded-lg text-gray-400 hover:text-red-500 hover:border-red-200 hover:bg-red-50 transition-colors"
                  title="Clear customer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAddCustomerModal(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 border border-[#014582]/30 bg-[#014582]/5 text-[#014582] rounded-lg text-sm font-semibold hover:bg-[#014582] hover:text-white transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add customer
              </button>
            </div>
            {manualCustomer ? (
              <p className="text-xs text-gray-600">
                Billing <strong>{manualCustomer.name}</strong>
                {manualCustomer.phone ? ` · ${manualCustomer.phone}` : ''}
                {manualCustomer.email ? ` · ${manualCustomer.email}` : ''}
              </p>
            ) : (
              <p className="text-xs text-gray-500">Select a customer before saving the invoice.</p>
            )}
          </div>
          )}

          {/* Line Items Selection & Editable Quantities / Prices */}
          <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Package className="w-5 h-5 text-[#014582]" /> Invoice Line Items & Pricing
              </h3>
              <div className="flex items-center gap-2 flex-wrap">
                {isManual && (
                  <>
                    <div className="min-w-[220px] max-w-sm">
                      <ProductPicker
                        selected={[]}
                        onChange={addManualProducts}
                        multiple
                        placeholder="Add products…"
                        allLocations
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddProductModal(true)}
                      className="flex items-center gap-1.5 px-3 py-2 border border-[#014582] text-[#014582] rounded-lg text-sm font-semibold hover:bg-[#014582]/5"
                    >
                      <Plus className="w-4 h-4" />
                      Add product
                    </button>
                  </>
                )}
                <span className="text-xs font-semibold text-sky-800 bg-sky-50 px-3 py-1 rounded-full border border-sky-100">
                  {activeItems.length} line item(s) selected
                </span>
              </div>
            </div>

            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-xs uppercase font-semibold text-gray-500 border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3 text-center w-12">Include</th>
                    <th className="px-4 py-3">Doc #</th>
                    <th className="px-4 py-3">Product Name</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3 text-right">Available Qty</th>
                    <th className="px-4 py-3 text-right min-w-[120px]">Invoice Qty</th>
                    <th className="px-4 py-3 text-right min-w-[120px]">Unit Price ({currencySymbol})</th>
                    <th className="px-4 py-3 text-right min-w-[90px]">Disc %</th>
                    <th className="px-4 py-3 text-right min-w-[90px]">Tax %</th>
                    <th className="px-4 py-3 text-right font-bold">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {lineDrafts.map((line, index) => {
                    const lineTotal =
                      line.quantity *
                      line.unitPrice *
                      (1 - (line.discount || 0) / 100) *
                      (1 + (line.taxRate || 0) / 100);

                    return (
                      <tr key={`${line.sourceId}-${line.productId}-${index}`} className="hover:bg-gray-50">
                        <td className="px-4 py-3 text-center">
                          <input
                            type="checkbox"
                            checked={line.selected}
                            onChange={(e) => handleItemSelectToggle(index, e.target.checked)}
                            className="w-4 h-4 text-[#014582] rounded border-gray-300 focus:ring-[#014582]"
                          />
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#014582] text-xs">
                          {line.docNumber}
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">{line.productName}</td>
                        <td className="px-4 py-3 font-mono text-xs text-gray-500">{line.sku}</td>
                        <td className="px-4 py-3 text-right text-gray-600 font-semibold">
                          {line.maxQuantity}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {line.selected ? (
                            <SalesNumberInput
                              min={1}
                              max={line.maxQuantity}
                              value={line.quantity}
                              onChange={(val) => handleUpdateItemField(index, 'quantity', val)}
                              className="w-20 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-[#014582] text-center inline-block"
                            />
                          ) : (
                            <span className="text-xs text-gray-400 italic">Excluded</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {line.selected ? (
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={line.unitPrice}
                              onChange={(e) =>
                                handleUpdateItemField(index, 'unitPrice', parseFloat(e.target.value) || 0)
                              }
                              className="w-24 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-[#014582] text-right inline-block"
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {line.selected ? (
                            <SalesNumberInput
                              min={0}
                              max={100}
                              value={line.discount}
                              onChange={(val) => handleUpdateItemField(index, 'discount', val)}
                              placeholder="0"
                              className="w-16 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-[#014582] text-right inline-block"
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {line.selected ? (
                            <SalesNumberInput
                              min={0}
                              max={100}
                              value={line.taxRate}
                              onChange={(val) => handleUpdateItemField(index, 'taxRate', val)}
                              placeholder="0"
                              className="w-16 px-2 py-1 border border-gray-300 rounded text-sm focus:ring-2 focus:ring-[#014582] text-right inline-block"
                            />
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-gray-900">
                          {line.selected ? formatAmount(lineTotal) : formatAmount(0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Delivery, Notes & Terms (further details — same idea as purchase invoices) */}
          <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#014582]" /> Delivery, Notes & Terms
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Shipping method</label>
                <select
                  value={shippingMethod}
                  onChange={(e) => setShippingMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                >
                  <option value="">Select…</option>
                  {SHIPPING_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Delivery terms</label>
                <select
                  value={deliveryTerms}
                  onChange={(e) => setDeliveryTerms(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                >
                  <option value="">Select…</option>
                  {DELIVERY_TERMS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Billing address</label>
                <textarea
                  rows={2}
                  value={formatAddressText(billingAddress) || (typeof billingAddress === 'string' && !billingAddress.trim().startsWith('{') ? billingAddress : '')}
                  onChange={(e) => setBillingAddress(String(e.target.value ?? ''))}
                  placeholder="Street, city, country"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Shipping address</label>
                <textarea
                  rows={2}
                  value={formatAddressText(shippingAddress) || (typeof shippingAddress === 'string' && !shippingAddress.trim().startsWith('{') ? shippingAddress : '')}
                  onChange={(e) => setShippingAddress(String(e.target.value ?? ''))}
                  placeholder="Street, city, country"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Terms & conditions</label>
                <textarea
                  rows={2}
                  value={termsConditions}
                  onChange={(e) => setTermsConditions(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Internal notes</label>
                <textarea
                  rows={2}
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  placeholder="Not shown on customer PDF"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Header Details & Financial Totals */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="lg:col-span-2 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-[#014582]" /> Invoice Details
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Payment Terms
                  </label>
                  <select
                    value={paymentTerms}
                    onChange={(e) => {
                      const next = e.target.value;
                      setPaymentTerms(next);
                      const opt = PAYMENT_TERM_OPTIONS.find((o) => o.value === next);
                      if (opt && opt.days != null) {
                        setDueDate(addDaysToDate(new Date().toISOString().slice(0, 10), opt.days));
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                  >
                    {PAYMENT_TERM_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>{o.value}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Due Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Reference No.</label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Customer PO / reference"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                  />
                </div>

                {showInstallmentSalesUi && (
                  <div className="md:col-span-2 rounded-lg border border-blue-100 bg-blue-50/60 p-4 space-y-3">
                    <label className="flex items-center gap-2 text-sm font-medium text-gray-800">
                      <input
                        type="checkbox"
                        className="rounded border-gray-300"
                        checked={isInstallmentSale}
                        onChange={(e) => {
                          setIsInstallmentSale(e.target.checked);
                          if (e.target.checked) setPaymentTerms('Installment');
                          else if (allowStandardSales) setPaymentTerms('Net 30');
                        }}
                      />
                      Installment-based payment plan
                    </label>
                    {isInstallmentSale && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Down payment
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={downPaymentAmount}
                            onChange={(e) => setDownPaymentAmount(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#014582] focus:outline-none"
                            placeholder="0.00"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Number of installments
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="120"
                            value={installmentCount}
                            onChange={(e) => setInstallmentCount(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#014582] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-gray-600 mb-1">
                            Frequency
                          </label>
                          <select
                            value={installmentFrequency}
                            onChange={(e) => setInstallmentFrequency(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#014582] focus:outline-none"
                          >
                            {INSTALLMENT_FREQUENCIES.map((f) => (
                              <option key={f.value} value={f.value}>
                                {f.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                    <p className="text-[11px] text-gray-600">
                      Schedule is stored on this sales invoice. Collections use existing Payments
                      and Accounting — no separate installment module.
                    </p>
                  </div>
                )}

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes / Instructions (Optional)
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Additional terms, instructions, or notes for customer..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Financial Summary Card */}
            <section className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
              <h3 className="text-lg font-bold text-gray-900 border-b pb-3">Summary</h3>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span className="font-semibold text-gray-900">{formatAmount(subtotal)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Discount Total</span>
                  <span className="font-semibold text-emerald-600">-{formatAmount(totalDiscount)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Tax Total</span>
                  <span className="font-semibold text-gray-900">{formatAmount(totalTax)}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-gray-600">
                  <span>Shipping</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={shippingCharges}
                    onChange={(e) => setShippingCharges(e.target.value)}
                    className="w-28 px-2 py-1 border border-gray-300 rounded text-right text-sm"
                    placeholder="0.00"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-gray-600">
                  <span>Other charges</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={otherCharges}
                    onChange={(e) => setOtherCharges(e.target.value)}
                    className="w-28 px-2 py-1 border border-gray-300 rounded text-right text-sm"
                    placeholder="0.00"
                  />
                </div>
                <div className="flex items-center justify-between gap-3 text-gray-600">
                  <span>Round off</span>
                  <input
                    type="number"
                    step="0.01"
                    value={roundOff}
                    onChange={(e) => setRoundOff(e.target.value)}
                    className="w-28 px-2 py-1 border border-gray-300 rounded text-right text-sm"
                    placeholder="0.00"
                  />
                </div>
                <div className="border-t pt-3 flex justify-between text-base font-bold text-gray-900">
                  <span>Grand Total</span>
                  <span className="text-[#014582] text-xl">{formatAmount(grandTotal)}</span>
                </div>
              </div>

              <div className="pt-4 space-y-3">
                <button
                  type="submit"
                  disabled={isSubmitting || activeItems.length === 0}
                  className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-[#014582] text-white rounded-lg text-sm font-semibold hover:bg-[#01366a] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating & Posting Invoice...
                    </>
                  ) : (
                    <>
                      <Receipt className="w-4 h-4" />
                      Create & Post Sales Invoice
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => router.push('/sales/invoices')}
                  className="w-full py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
              </div>
            </section>
          </div>
        </form>
      )}

      <CustomerPickerModal
        isOpen={showCustomerPicker}
        onClose={() => setShowCustomerPicker(false)}
        onSelect={selectManualCustomer}
        selectedId={manualCustomer?.id}
      />

      {showAddCustomerModal && (
        <CustomerFormModal
          saving={savingCustomer}
          onCancel={() => setShowAddCustomerModal(false)}
          onSave={async (data) => {
            setSavingCustomer(true);
            try {
              const created = await customerService.createCustomer(data);
              setShowAddCustomerModal(false);
              selectManualCustomer(created);
            } catch (err: any) {
              alert(err?.message || 'Failed to create customer');
            } finally {
              setSavingCustomer(false);
            }
          }}
        />
      )}

      {showAddProductModal && (
        <QuickAddProductModal
          onCancel={() => setShowAddProductModal(false)}
          onCreated={addCreatedProductToInvoice}
        />
      )}
    </div>
  );
}

export default function CreateInvoicePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-[#014582]" />
        </div>
      }
    >
      <CreateInvoicePageInner />
    </Suspense>
  );
}

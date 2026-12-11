// app/lib/types/quotation.ts

export interface QuotationItem {
  id: string;
  quotationId: string;
  productId: string;
  productName: string;
  sku: string;
  itemTag?: string;
  description?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  notes?: string;
}

export interface ConvertedOrder {
  id: string;
  orderNumber: string;
  orderStatus: string;
  createdAt?: string;
}

export interface Quotation {
  id: string;
  quotationNumber: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCompany?: string;
  quotationDate: string;
  validUntil: string;
  salesPerson?: string;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Rejected' | 'Expired' | 'Partially Converted' | 'Converted' | 'Cancelled' | 'Pending Approval' | 'Approved';
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  grandTotal: number;
  notes?: string;
  termsConditions?: string;
  /** Letter-style fields */
  referenceNo?: string;
  attentionOf?: string;
  subject?: string;
  openingText?: string;
  validityText?: string;
  deliveryTerms?: string;
  advanceTerms?: string;
  exclusions?: string;
  warranty?: string;
  gstNote?: string;
  sentAt?: string;
  acceptedAt?: string;
  rejectedAt?: string;
  convertedAt?: string;
  convertedOrderId?: string;
  createdBy: string;
  updatedBy?: string;
  isActive: boolean;
  isDeleted: boolean;
  userId: string;
  createdAt: string;
  updatedAt: string;
  items: QuotationItem[];
  convertedOrder?: ConvertedOrder;
}

export interface QuotationStats {
  total: number;
  draft: number;
  sent: number;
  accepted: number;
  rejected: number;
  expired: number;
  converted: number;
  totalValue: number;
  convertedValue: number;
}

export type QuotationPricingSource =
  | 'CUSTOMER_NEGOTIATED'
  | 'PRICE_LIST'
  | 'STANDARD_SELLING'
  | 'MANUAL';

export interface QuotationLineDraft {
  productId: string;
  productName: string;
  sku: string;
  itemTag?: string;
  description?: string;
  unit?: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  taxRate: number;
  /** When true, backend keeps the user-entered unitPrice */
  manualPriceOverride?: boolean;
  pricingSource?: QuotationPricingSource | string;
  currencyCode?: string;
  unitName?: string;
  listPrice?: number;
  minOrderQty?: number;
  pricingMessages?: string[];
  pricingWarnings?: string[];
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
}

export interface Product {
  id: string;
  _id?: string;
  name: string;
  sku: string;
  sellingPrice: number;
  taxRate?: number;
  currentStock?: number;
  availableStock?: number;
  stockUnitName?: string;
  categoryName?: string;
  barcodeNumber?: string;
  costPrice?: number;
}

export interface Pagination {
  total: number;
  page: number;
  limit: number;
  pages: number;
  hasNext: boolean;
  hasPrev: boolean;
  nextPage?: number;
  prevPage?: number;
  startIndex: number;
  endIndex: number;
  isAllRecords: boolean;
}

export interface QuotationListResponse {
  success: boolean;
  count: number;
  data: Quotation[];
  kpi?: QuotationStats;
  stats?: Record<string, any>;
  pagination?: Pagination;
}

export interface QuotationDetailResponse {
  success: boolean;
  data: Quotation;
}

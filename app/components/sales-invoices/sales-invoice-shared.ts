export const PAYMENT_TERM_OPTIONS: Array<{ value: string; days: number | null }> = [
  { value: 'Due on Receipt', days: 0 },
  { value: 'Net 7', days: 7 },
  { value: 'Net 15', days: 15 },
  { value: 'Net 30', days: 30 },
  { value: 'Net 45', days: 45 },
  { value: 'Net 60', days: 60 },
  { value: 'Net 90', days: 90 },
  { value: 'Installment', days: null },
];

export const SHIPPING_METHODS = [
  'Courier',
  'Road Freight',
  'Sea Freight',
  'Air Freight',
  'Customer Pickup',
  'Own Delivery',
];

export const DELIVERY_TERMS = [
  'Ex-Works (EXW)',
  'Free on Board (FOB)',
  'Cost & Freight (CFR)',
  'CIF',
  'Delivered (DAP / DDP)',
  'Door Delivery',
];

export function toAmount(value: string | number | undefined | null) {
  const n = parseFloat(String(value ?? ''));
  return Number.isFinite(n) ? n : 0;
}

/** Safe trim — never assumes value is a string. */
export function asText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  try {
    return String(value).trim();
  } catch {
    return '';
  }
}

const ADDRESS_KEYS = [
  'text',
  'street',
  'addressLine1',
  'addressLine2',
  'line1',
  'line2',
  'address',
  'city',
  'state',
  'postalCode',
  'zip',
  'zipCode',
  'country',
] as const;

/** True when object looks like a postal address (not preferences / CRM metadata). */
function looksLikeAddress(value: unknown): boolean {
  if (value == null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value !== 'object' || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return ADDRESS_KEYS.some((k) => typeof o[k] === 'string' && String(o[k]).trim().length > 0);
}

function isPreferencesBlob(value: unknown): boolean {
  if (typeof value === 'string') {
    const s = value.trim();
    if (!s.startsWith('{')) return false;
    try {
      return isPreferencesBlob(JSON.parse(s));
    } catch {
      return false;
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  const metaKeys = ['industry', 'customerGroup', 'marketSegment', 'fromLeadId', 'defaultCurrency', 'website'];
  const hasMeta = metaKeys.some((k) => k in o);
  return hasMeta && !looksLikeAddress(o);
}

/**
 * Normalize customer address JSON / string for invoice textareas.
 * Ignores preferences-like objects (industry, customerGroup, etc.).
 */
export function formatAddressText(value: unknown): string {
  if (value == null || value === '') return '';
  if (isPreferencesBlob(value)) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value !== 'object' || Array.isArray(value)) return '';
  if (!looksLikeAddress(value)) return '';
  const o = value as Record<string, unknown>;
  if (typeof o.text === 'string' && o.text.trim()) return o.text.trim();
  if (typeof o.address === 'string' && o.address.trim()) return o.address.trim();
  const parts = [
    o.street,
    o.addressLine1,
    o.line1,
    o.addressLine2,
    o.line2,
    o.city,
    o.state,
    o.postalCode,
    o.zip,
    o.zipCode,
    o.country,
  ]
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    .map((p) => p.trim());
  return parts.join(', ');
}

export function addDaysToDate(date: string, days: number): string {
  const base = date ? new Date(date) : new Date();
  base.setDate(base.getDate() + days);
  return base.toISOString().split('T')[0];
}

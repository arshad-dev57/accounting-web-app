export type SettingsNavItem = {
  href: string;
  label: string;
  iconKey:
    | 'company'
    | 'invoice'
    | 'currency'
    | 'units'
    | 'agents'
    | 'categories'
    | 'brands'
    | 'fields'
    | 'backup'
    | 'pdf'
    | 'quotation'
    | 'themes';
};

export const SETTINGS_NAV: SettingsNavItem[] = [
  { href: '/settings/company-info', label: 'Company Info', iconKey: 'company' },
  { href: '/settings/themes', label: 'Themes', iconKey: 'themes' },
  { href: '/settings/invoice-numbers', label: 'Invoice Numbers', iconKey: 'invoice' },
  { href: '/settings/currency', label: 'Currency', iconKey: 'currency' },
  { href: '/settings/pdf-reports', label: 'PDF Reports', iconKey: 'pdf' },
  { href: '/settings/sales-layout', label: 'Sales Layout', iconKey: 'pdf' },
  { href: '/settings/balance-sheet-layout', label: 'Financial Report Layout', iconKey: 'pdf' },
  { href: '/settings/purchase-layout', label: 'Purchase Layout', iconKey: 'pdf' },
  { href: '/settings/quotation-design', label: 'Quotation Design', iconKey: 'quotation' },
  { href: '/settings/units', label: 'Units', iconKey: 'units' },
  { href: '/settings/sales-agents', label: 'Sales Agents', iconKey: 'agents' },
  { href: '/settings/categories', label: 'Categories', iconKey: 'categories' },
  { href: '/settings/brands', label: 'Brands', iconKey: 'brands' },
  { href: '/settings/product-fields', label: 'Product Fields', iconKey: 'fields' },
  { href: '/settings/backup-restore', label: 'Backup & Restore', iconKey: 'backup' },
];

/** Shared event so sidebar "Save Settings" can trigger the active page save. */
export const SETTINGS_SAVE_EVENT = 'settings:save';

export function requestSettingsSave() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SETTINGS_SAVE_EVENT));
}

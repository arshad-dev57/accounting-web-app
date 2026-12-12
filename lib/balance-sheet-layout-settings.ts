import { browserCompanyAuthHeaders } from './company-api-headers';

export const BALANCE_SHEET_LAYOUTS = [
  { value: 'standard', label: 'Standard', description: 'Original report format' },
  { value: 'ledger', label: 'Ledger', description: 'Framed serif layout with a burgundy rule' },
  { value: 'statement', label: 'Financial Statement', description: 'Monochrome sections with ruled totals' },
  { value: 'blue', label: 'Blue Statement', description: 'Navy headings and blue total bands' },
] as const;

export type BalanceSheetLayout = (typeof BALANCE_SHEET_LAYOUTS)[number]['value'];

export async function requestBalanceSheetLayout(layout?: BalanceSheetLayout): Promise<BalanceSheetLayout> {
  const response = await fetch('/api/pdf-report-settings/balance-sheet-layout', {
    method: layout ? 'PUT' : 'GET',
    headers: browserCompanyAuthHeaders(),
    body: layout ? JSON.stringify({ layout }) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new Error(result?.message || 'Could not load Balance Sheet layout');
  }
  return BALANCE_SHEET_LAYOUTS.find(({ value }) => value === result.data?.layout)?.value || 'standard';
}

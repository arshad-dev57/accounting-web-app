import type { BalanceSheetCategory, BalanceSheetData, BalanceSheetItem } from '../app/api/balance-sheet/route';
import {
  generateFinancialStatementPdf,
  type FinancialLayoutStyle,
  type FinancialStatementOptions,
  type FinancialStatementRow,
} from './pdf-financial-statement';

const dateLabel = (date?: string) => {
  if (!date || Number.isNaN(Date.parse(date))) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(date));
};

function indexedItems(items: BalanceSheetItem[]) {
  const counts = new Map<string, number>();
  return new Map(items.map((item) => {
    const key = item.code ? `code:${item.code}` : `name:${item.name.trim().toLowerCase()}`;
    const occurrence = (counts.get(key) || 0) + 1;
    counts.set(key, occurrence);
    return [`${key}:${occurrence}`, item];
  }));
}

function sectionRows(
  title: 'Assets' | 'Liabilities' | 'Equity',
  current: BalanceSheetCategory[],
  previous: BalanceSheetCategory[] | undefined,
  total: number,
  priorTotal: number | undefined
): FinancialStatementRow[] {
  const rows: FinancialStatementRow[] = [{ label: title.toUpperCase(), kind: 'section' }];
  const currentCategories = new Map(current.map((category) => [category.name, category]));
  const priorCategories = new Map(previous?.map((category) => [category.name, category]));
  const categories = new Set([...currentCategories.keys(), ...priorCategories.keys()]);
  for (const name of categories) {
    const now = currentCategories.get(name);
    const before = priorCategories.get(name);
    const currentItems = indexedItems(now?.items || []);
    const priorItems = indexedItems(before?.items || []);
    for (const key of new Set([...currentItems.keys(), ...priorItems.keys()])) {
      const item = currentItems.get(key);
      const prior = priorItems.get(key);
      rows.push({
        label: item?.name || prior?.name || '',
        kind: 'item',
        values: [item?.amount || 0, previous ? prior?.amount || 0 : null],
      });
    }
    if (title === 'Assets' && name.toLowerCase() === 'current') {
      rows.push({ label: 'Total Current Assets', kind: 'subtotal', values: [now?.total || 0, previous ? before?.total || 0 : null] });
    }
  }
  rows.push({ label: `Total ${title}`, kind: title === 'Assets' ? 'major' : 'total', values: [total, priorTotal ?? null] });
  return rows;
}

export function generateBalanceSheetPdf(
  data: BalanceSheetData,
  layout: FinancialLayoutStyle,
  options: FinancialStatementOptions
) {
  const prior = data.comparison;
  const date = dateLabel(data.asOfDate);
  const comparisonDate = dateLabel(prior?.asOfDate || data.comparisonDate);
  const liabilitiesAndEquity = data.totalLiabilities + data.totalEquity;
  const statement: FinancialStatementRow[] = [
    ...sectionRows('Assets', data.assets, prior?.assets, data.totalAssets, prior?.totalAssets),
    ...sectionRows('Liabilities', data.liabilities, prior?.liabilities, data.totalLiabilities, prior?.totalLiabilities),
    ...sectionRows('Equity', data.equity, prior?.equity, data.totalEquity, prior?.totalEquity),
    {
      label: 'Total Liabilities and Equity',
      kind: 'major',
      values: [liabilitiesAndEquity, prior ? prior.totalLiabilities + prior.totalEquity : null],
    },
  ];
  const differences = [[date, data.totalAssets - liabilitiesAndEquity], ...(prior
    ? [[comparisonDate, prior.totalAssets - prior.totalLiabilities - prior.totalEquity]] : [])] as [string, number][];
  const notices: Array<string | { label: string; amount: number }> = differences
    .filter(([, difference]) => Math.abs(difference) >= 0.01)
    .map(([label, difference]) => ({ label: `${label}: Assets less liabilities and equity`, amount: difference }));
  if (comparisonDate && !prior) notices.push('Prior-year balances are unavailable for this fiscal period.');

  return generateFinancialStatementPdf({
    title: 'Balance Sheet',
    period: `As of ${date || '-'}`,
    columns: [
      { label: '', width: 0.55 },
      { label: date || 'Current', width: 0.225 },
      { label: comparisonDate || 'Prior Year', width: 0.225 },
    ],
    rows: statement,
    notices,
  }, layout, options);
}

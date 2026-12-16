import type { Customer } from '../app/api/account-recievables/route';
import type { CashFlowData, CashFlowItem } from '../app/api/cash-flow/route';
import type { PLData, ReportItem } from '../app/api/profit-loss/route';
import {
  generateFinancialStatementPdf,
  type FinancialLayoutStyle,
  type FinancialStatementOptions,
  type FinancialStatementRow,
} from './pdf-financial-statement';

function dateLabel(value?: string) {
  if (!value || Number.isNaN(Date.parse(value))) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(value));
}

function rangeLabel(data: PLData, fallback: string) {
  const start = dateLabel(data.periodStart);
  const end = dateLabel(data.periodEnd);
  if (start && end && start !== end) return `${start} - ${end}`;
  return end || start || data.periodText || fallback;
}

function itemRows(current: ReportItem[], previous?: ReportItem[]): FinancialStatementRow[] {
  function byAccount(items: ReportItem[]) {
    const accounts = new Map<string, ReportItem>();
    for (const item of items) {
      const key = item.code ? `code:${item.code}` : `name:${item.name}`;
      const existing = accounts.get(key);
      accounts.set(key, { ...item, amount: item.amount + (existing?.amount || 0) });
    }
    return accounts;
  }
  const currentAccounts = byAccount(current);
  const previousAccounts = byAccount(previous || []);
  return [...new Set([...currentAccounts.keys(), ...previousAccounts.keys()])].map((key) => {
    const now = currentAccounts.get(key);
    const before = previousAccounts.get(key);
    return {
      label: now?.name || before?.name || '',
      values: [now?.amount || 0, previous ? before?.amount || 0 : null],
      kind: 'item',
    };
  });
}

export function generateProfitLossPdf(data: PLData, layout: FinancialLayoutStyle, options: FinancialStatementOptions) {
  const prior = data.comparison;
  const section = (label: string): FinancialStatementRow => ({ label, kind: 'section' });
  const total = (label: string, field: 'totalRevenue' | 'grossProfit' | 'operatingExpenses' | 'netProfit',
    kind: 'subtotal' | 'total' | 'major'): FinancialStatementRow => ({
    label, kind, values: [data[field], prior?.[field] ?? null],
  });
  const rows: FinancialStatementRow[] = [
    section('REVENUE'),
    ...itemRows(data.revenueItems, prior?.revenueItems),
    total('Total Revenue', 'totalRevenue', 'subtotal'),
    { label: 'Cost of Goods Sold', kind: 'item', values: [data.costOfGoodsSold, prior?.costOfGoodsSold ?? null] },
    total('Gross Profit', 'grossProfit', 'major'),
    section('OPERATING EXPENSES'),
    ...itemRows(data.expenseItems, prior?.expenseItems),
    total('Total Operating Expenses', 'operatingExpenses', 'total'),
  ];
  if (data.otherIncomeItems.length || prior?.otherIncomeItems.length) {
    rows.push(section('OTHER INCOME'), ...itemRows(data.otherIncomeItems, prior?.otherIncomeItems));
  }
  if (data.otherExpenseItems.length || prior?.otherExpenseItems.length) {
    rows.push(section('OTHER EXPENSES'), ...itemRows(data.otherExpenseItems, prior?.otherExpenseItems));
  }
  rows.push(
    total('Net Profit / Loss', 'netProfit', 'major'),
    { label: 'Net Profit Margin', kind: 'item',
      values: [`${data.netProfitMargin.toFixed(2)}%`, prior ? `${prior.netProfitMargin.toFixed(2)}%` : null] },
  );
  const period = rangeLabel(data, 'Current Period');
  return generateFinancialStatementPdf({
    title: 'Profit & Loss',
    period: `Period: ${period}`,
    columns: [
      { label: '', width: 0.53 },
      { label: period, width: 0.235 },
      { label: prior ? rangeLabel(prior, 'Prior Year') : 'Prior Year', width: 0.235 },
    ],
    rows,
    notices: prior ? undefined : ['Prior-year figures are unavailable for this period.'],
  }, layout, options);
}

function activityRows(items: CashFlowItem[]): FinancialStatementRow[] {
  return items.map((item) => ({ label: item.name, kind: 'item', values: [item.amount] }));
}

export function generateCashFlowPdf(data: CashFlowData, layout: FinancialLayoutStyle, options: FinancialStatementOptions) {
  const period = data.periodText || 'Current Period';
  const section = (label: string): FinancialStatementRow => ({ label, kind: 'section' });
  const net = (label: string, amount: number, kind: 'subtotal' | 'major'): FinancialStatementRow => ({
    label, kind, values: [amount],
  });
  return generateFinancialStatementPdf({
    title: 'Cash Flow',
    ledger: 'Cash',
    period: `Period: ${period}`,
    columns: [
      { label: '', width: 0.72 },
      { label: period, width: 0.28 },
    ],
    rows: [
      section('OPERATING ACTIVITIES'),
      ...activityRows(data.operatingItems),
      net('Net Cash from Operating Activities', data.cashFlowFromOperations, 'subtotal'),
      section('INVESTING ACTIVITIES'),
      ...activityRows(data.investingItems),
      net('Net Cash from Investing Activities', data.cashFlowFromInvesting, 'subtotal'),
      section('FINANCING ACTIVITIES'),
      ...activityRows(data.financingItems),
      net('Net Cash from Financing Activities', data.cashFlowFromFinancing, 'subtotal'),
      net('Net Increase / (Decrease) in Cash', data.netCashFlow, 'major'),
      { label: 'Opening Cash Balance', kind: 'item', values: [data.openingCashBalance] },
      net('Closing Cash Balance', data.closingCashBalance, 'major'),
      { label: 'Net Cash Flow Change', kind: 'item', values: [`${Number(data.netCashFlowPercentage || 0).toFixed(1)}%`] },
    ],
  }, layout, options);
}

export function generateReceivablesPdf(
  customers: Customer[],
  filters: { status: string; search: string; asOf: string },
  layout: FinancialLayoutStyle,
  options: FinancialStatementOptions
) {
  const details: FinancialStatementRow[] = customers.map((customer) => ({
    label: customer.name,
    kind: 'item',
    values: [String(customer.totalInvoices), customer.totalAmount, customer.paidAmount, customer.outstandingAmount],
  }));
  return generateFinancialStatementPdf({
    title: 'Accounts Receivable',
    ledger: 'Accounts Receivable',
    period: `As of ${dateLabel(filters.asOf)}`,
    metadata: [`Status: ${filters.status}`, ...(filters.search ? [`Search: ${filters.search}`] : []),
      `${customers.length} ${customers.length === 1 ? 'customer' : 'customers'}`],
    columns: [
      { label: 'Customer', width: 0.39 },
      { label: 'Invoices', width: 0.12 },
      { label: 'Invoiced', width: 0.15 },
      { label: 'Paid', width: 0.15 },
      { label: 'Outstanding', width: 0.19 },
    ],
    rows: [
      { label: 'CUSTOMER BALANCES', kind: 'section' },
      ...details,
      ...(!details.length ? [{ label: 'No matching customers', kind: 'item' as const, values: ['', '', '', ''] }] : []),
      {
        label: 'Total Receivables',
        kind: 'major',
        values: [
          String(customers.reduce((sum, customer) => sum + customer.totalInvoices, 0)),
          customers.reduce((sum, customer) => sum + customer.totalAmount, 0),
          customers.reduce((sum, customer) => sum + customer.paidAmount, 0),
          customers.reduce((sum, customer) => sum + customer.outstandingAmount, 0),
        ],
      },
    ],
  }, layout, options);
}

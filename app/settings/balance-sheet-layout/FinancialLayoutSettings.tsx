'use client';

import { useEffect, useState } from 'react';
import { Eye, Loader2, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { balanceSheetService, type BalanceSheetCategory, type BalanceSheetData } from '../../api/balance-sheet/route';
import { BALANCE_SHEET_LAYOUTS, requestBalanceSheetLayout, type BalanceSheetLayout } from '../../../lib/balance-sheet-layout-settings';
import { profitLossService, type PLData } from '../../api/profit-loss/route';
import { cashFlowService, type CashFlowData } from '../../api/cash-flow/route';
import { buildStandardReceivablesPdf, type Customer, type Summary } from '../../api/account-recievables/route';
import { useCompanyOptional } from '../../../lib/company-context';

function category(name: string, entries: Array<[string, number]>): BalanceSheetCategory {
  const items = entries.map(([label, amount]) => ({ name: label, amount: amount * 1000 }));
  return { name, items, total: items.reduce((total, item) => total + item.amount, 0) };
}

function sampleStatement(prior = false): BalanceSheetData {
  return {
    asOfDate: prior ? '2025-11-30' : '2026-11-30',
    totalAssets: prior ? 6_000_000 : 7_000_000,
    totalLiabilities: prior ? 2_500_000 : 3_000_000,
    totalEquity: prior ? 3_500_000 : 4_000_000,
    assets: [
      category('Current', [['Cash and bank', prior ? 1000 : 1200], ['Trade receivables', prior ? 700 : 800], ['Inventory', prior ? 800 : 1000]]),
      category('Fixed', [['Property, plant and equipment, net', prior ? 3500 : 4000]]),
    ],
    liabilities: [
      category('Current', [['Trade payables', prior ? 1200 : 1400]]),
      category('Long term', [['Long-term borrowings', prior ? 1300 : 1600]]),
    ],
    equity: [category('Owners Equity', [['Share capital', 2500], ['Retained earnings', prior ? 1000 : 1500]])],
  };
}

const reports = [
  { value: 'balance', label: 'Balance Sheet' },
  { value: 'profit-loss', label: 'Profit & Loss' },
  { value: 'cash-flow', label: 'Cash Flow' },
  { value: 'receivables', label: 'Accounts Receivable' },
] as const;
type ReportKind = typeof reports[number]['value'];

function sampleProfitLoss(prior = false): PLData {
  const year = prior ? '2025' : '2026';
  return {
    periodText: `November ${year}`, periodStart: `${year}-11-01`, periodEnd: `${year}-11-30`,
    totalRevenue: prior ? 1_800_000 : 2_400_000,
    costOfGoodsSold: prior ? 960_000 : 1_300_000,
    grossProfit: prior ? 840_000 : 1_100_000,
    operatingExpenses: prior ? 450_000 : 500_000,
    netProfit: prior ? 390_000 : 600_000, netProfitMargin: prior ? 21.67 : 25,
    revenueItems: [{ code: '4000', name: 'Sales revenue', amount: prior ? 1_800_000 : 2_400_000 }],
    expenseItems: [
      { code: '5100', name: 'Payroll', amount: prior ? 300_000 : 350_000 },
      { code: '5200', name: 'Rent and utilities', amount: 150_000 },
    ],
    otherIncomeItems: [], otherExpenseItems: [],
  };
}

function sampleCashFlow(): CashFlowData {
  return {
    periodText: 'November 2026',
    openingCashBalance: 1_200_000,
    closingCashBalance: 1_450_000,
    netCashFlow: 250_000,
    netCashFlowPercentage: 20.8,
    cashFlowFromOperations: 400_000,
    cashFlowFromInvesting: -100_000,
    cashFlowFromFinancing: -50_000,
    operatingItems: [
      { name: 'Cash receipts from customers', amount: 2_400_000, type: 'Inflow' },
      { name: 'Cash paid to suppliers', amount: -1_600_000, type: 'Outflow' },
      { name: 'Cash paid for salaries', amount: -400_000, type: 'Outflow' },
    ],
    investingItems: [{ name: 'Purchase of equipment', amount: -100_000, type: 'Outflow' }],
    financingItems: [{ name: 'Loan repayment', amount: -50_000, type: 'Outflow' }],
  };
}

const sampleCustomers: Customer[] = [
  { id: 'sample-1', name: 'Atlas Industrial Supplies', email: '', phone: '', totalInvoices: 3,
    totalAmount: 850_000, paidAmount: 250_000, outstandingAmount: 600_000, invoices: [], lastPaymentDate: null },
  { id: 'sample-2', name: 'Coastal Trading', email: '', phone: '', totalInvoices: 2,
    totalAmount: 400_000, paidAmount: 100_000, outstandingAmount: 300_000, invoices: [], lastPaymentDate: null },
];
const sampleSummary: Summary = { totalOutstanding: 900_000, overdue: 300_000, dueThisWeek: 100_000,
  dueThisMonth: 200_000, activeCustomers: 2 };

async function createPreview(layout: BalanceSheetLayout, kind: ReportKind, company: string) {
  const options = { company, currency: 'PKR', fiscalYear: '2026', preview: true };
  const format = (value: number) => `PKR ${value.toLocaleString('en-GB')}`;
  if (kind === 'balance') {
    const current = sampleStatement();
    return layout === 'standard' ? balanceSheetService.buildStandardPdf(current, format, 'Illustrative figures')
      : (await import('../../../lib/pdf-balance-sheet')).generateBalanceSheetPdf(
          { ...current, comparison: sampleStatement(true) }, layout, options);
  }
  if (kind === 'profit-loss') {
    const current = sampleProfitLoss();
    return layout === 'standard' ? profitLossService.buildStandardPdf(current, format)
      : (await import('../../../lib/pdf-accounting-reports')).generateProfitLossPdf(
          { ...current, comparison: sampleProfitLoss(true) }, layout, options);
  }
  if (kind === 'cash-flow') {
    const current = sampleCashFlow();
    return layout === 'standard' ? cashFlowService.buildStandardPdf(current, format, current.periodText)
      : (await import('../../../lib/pdf-accounting-reports')).generateCashFlowPdf(current, layout, options);
  }
  return layout === 'standard'
    ? buildStandardReceivablesPdf(sampleCustomers, sampleSummary, 'All', '', 'PKR')
    : (await import('../../../lib/pdf-accounting-reports')).generateReceivablesPdf(sampleCustomers,
        { status: 'All', search: '', asOf: '2026-11-30' }, layout, options);
}

export default function FinancialLayoutSettings() {
  const company = useCompanyOptional();
  return <BalanceSheetLayoutEditor key={company?.activeCompanyId || ''} companyName={company?.activeCompany?.name} />;
}

function BalanceSheetLayoutEditor({ companyName }: { companyName?: string }) {
  const [layout, setLayout] = useState<BalanceSheetLayout>('standard');
  const [kind, setKind] = useState<ReportKind>('balance');
  const [preview, setPreview] = useState<{ url: string; layout: BalanceSheetLayout; kind: ReportKind }>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    requestBalanceSheetLayout()
      .then((saved) => { if (active) setLayout(saved); })
      .catch((error: unknown) => {
        if (active) setError(error instanceof Error ? error.message : 'Could not load Balance Sheet layout');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url); }, [preview]);

  async function showPreview(selected = layout, report = kind) {
    setPreviewing(true);
    try {
      const pdf = await createPreview(selected, report, companyName || 'Bisonstechs ERP');
      setPreview({ url: URL.createObjectURL(pdf.output('blob')), layout: selected, kind: report });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate PDF preview');
    } finally {
      setPreviewing(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      await requestBalanceSheetLayout(layout);
      toast.success('Financial report layout saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not save financial report layout');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Financial Report Layout</h1>
        <p className="mt-1 text-sm text-gray-600">Choose the format for Balance Sheet, Profit & Loss, Cash Flow and Accounts Receivable prints and PDFs.</p>
      </header>
      {loading ? (
        <p role="status" className="flex items-center gap-2 text-sm text-gray-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Balance Sheet layout…
        </p>
      ) : error ? (
        <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-white p-5">
          <p className="text-sm text-red-700">{error}</p>
          <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => {
            setError('');
            setLoading(true);
            setAttempt((value) => value + 1);
          }}>Retry</button>
        </div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
            <fieldset className="space-y-3" disabled={saving || previewing}>
              <legend className="text-base font-semibold text-gray-900">Print layout</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {BALANCE_SHEET_LAYOUTS.map(({ value, label, description }) => (
                  <label key={value} className={`flex cursor-pointer gap-2 rounded-lg border p-3 text-sm ${layout === value ? 'border-[#014582] bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}>
                    <input type="radio" name="balance-sheet-layout" value={value} checked={layout === value}
                      className="mt-0.5 self-start accent-[#014582]"
                      onChange={() => {
                        setLayout(value);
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
            <button type="button" disabled={saving} onClick={save}
              className="inline-flex items-center gap-2 rounded-lg bg-[#014582] px-4 py-2 text-sm font-semibold text-white hover:bg-[#01366a] disabled:opacity-50">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Financial Report Layout
            </button>
          </section>
          <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="text-base font-semibold text-gray-900">Print preview</h2>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex-1 text-sm font-medium text-gray-700">
                Report
                <select className="mt-1 block w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
                  value={kind} disabled={previewing} onChange={(event) => {
                    const selected = event.target.value as ReportKind;
                    setKind(selected);
                    if (preview) void showPreview(layout, selected);
                  }}>
                  {reports.map((report) => <option key={report.value} value={report.value}>{report.label}</option>)}
                </select>
              </label>
              <button type="button" disabled={previewing} onClick={() => showPreview()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#014582] px-4 py-2 text-sm font-semibold text-[#014582] hover:bg-blue-50 disabled:opacity-50">
                {previewing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Preview PDF
              </button>
            </div>
            {preview?.layout === layout && preview.kind === kind && (
              <iframe title="Financial report PDF preview" src={preview.url} className="h-[650px] w-full rounded-lg border border-gray-200" />
            )}
          </section>
        </div>
      )}
    </div>
  );
}

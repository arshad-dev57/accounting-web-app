import type { ComponentType } from 'react';
import type { ModuleViewHostConfig } from '../../components/ModuleViewHost';

type Loader = ModuleViewHostConfig['viewLoaders'][string];

function loader(
  importFn: () => Promise<Record<string, unknown>>,
  exportName: string,
): Loader {
  return () =>
    importFn().then((mod) => {
      const Comp = (mod[exportName] ?? mod.default) as ComponentType | undefined;
      if (!Comp) {
        console.error(`[ModuleViewHost] Missing export "${exportName}" (and no default)`);
      }
      return { default: Comp as ComponentType };
    });
}

// ─── Sales ───────────────────────────────────────────────────────────
export const SALES_KEEP_ALIVE_ROUTES = [
  '/sales/dashboard',
  '/sales/reports',
  '/sales/products',
  '/sales/quotations',
  '/sales/orders',
  '/sales/customers',
  '/sales/deliveries',
  '/sales/deliveries/create',
  '/sales/invoices',
  '/sales/invoices/create',
  '/sales/installments',
  '/sales/sales-payment',
  '/sales/sales-payment/create',
  '/sales/returns',
  '/sales/refunds',
] as const;

export const salesViewHostConfig: ModuleViewHostConfig = {
  routes: SALES_KEEP_ALIVE_ROUTES,
  viewLoaders: {
    '/sales/dashboard': loader(() => import('@/sales/dashboard/page'), 'SalesDashboardPage'),
    '/sales/reports': loader(() => import('@/sales/reports/page'), 'SalesReportsPage'),
    '/sales/products': loader(() => import('@/sales/products/page'), 'SalesProductsPage'),
    '/sales/quotations': loader(() => import('@/sales/quotations/page'), 'QuotationsPage'),
    '/sales/orders': loader(() => import('@/sales/orders/page'), 'SalesOrdersPage'),
    '/sales/customers': loader(() => import('@/sales/customers/page'), 'SalesCustomersPage'),
    '/sales/deliveries': loader(() => import('@/sales/deliveries/page'), 'DeliveriesPage'),
    '/sales/deliveries/create': loader(() => import('@/sales/deliveries/create/page'), 'default'),
    '/sales/invoices': loader(() => import('@/sales/invoices/page'), 'SalesInvoicesPage'),
    '/sales/invoices/create': loader(() => import('@/sales/invoices/create/page'), 'default'),
    '/sales/installments': loader(() => import('@/sales/installments/page'), 'default'),
    '/sales/sales-payment': loader(() => import('@/sales/sales-payment/page'), 'SalesPaymentsPage'),
    '/sales/sales-payment/create': loader(() => import('@/sales/sales-payment/create/page'), 'default'),
    '/sales/returns': loader(() => import('@/sales/returns/page'), 'SalesReturnsPage'),
    '/sales/refunds': loader(() => import('@/sales/refunds/page'), 'SalesRefundsPage'),
  },
};

// ─── Accounting ──────────────────────────────────────────────────────
export const ACCOUNTING_KEEP_ALIVE_ROUTES = [
  '/accounting/dashboard',
  '/accounting/accounts',
  '/accounting/bank-Accounts',
  '/accounting/invoices',
  '/accounting/sales-invoices',
  '/accounting/purchase-invoices',
  '/accounting/sales-payments',
  '/accounting/sales-payments/create',
  '/accounting/purchase-payments',
  '/accounting/accounts-receivable',
  '/accounting/installments',
  '/accounting/expenses',
  '/accounting/budgets',
  '/accounting/budgets/vs-actual',
  '/accounting/accounts-payable',
  '/accounting/income',
  '/accounting/journal-entries',
  '/accounting/general-ledger',
  '/accounting/trial-balance',
  '/accounting/fixed-assets',
  '/accounting/loans-borrowings',
  '/accounting/capital-equity',
  '/accounting/cost-centers',
  '/accounting/reports',
  '/accounting/profit-loss',
  '/accounting/balance-sheet',
  '/accounting/cash-flow',
  '/accounting/aged-recievables',
  '/accounting/fiscal-years',
] as const;

export const accountingViewHostConfig: ModuleViewHostConfig = {
  routes: ACCOUNTING_KEEP_ALIVE_ROUTES,
  viewLoaders: {
    '/accounting/dashboard': loader(() => import('@/accounting/dashboard/page'), 'AccountingDashboard'),
    '/accounting/accounts': loader(() => import('@/accounting/accounts/page'), 'ChartOfAccountsPage'),
    '/accounting/bank-Accounts': loader(() => import('@/accounting/bank-Accounts/page'), 'BankAccountsPage'),
    '/accounting/invoices': loader(() => import('@/accounting/invoices/page'), 'InvoicesPage'),
    '/accounting/sales-invoices': loader(
      () => import('@/accounting/sales-invoices/page'),
      'AccountingSalesInvoicesView'
    ),
    '/accounting/purchase-invoices': loader(
      () => import('@/accounting/purchase-invoices/page'),
      'AccountingPurchaseInvoicesView'
    ),
    '/accounting/sales-payments': loader(
      () => import('@/accounting/sales-payments/page'),
      'AccountingSalesPaymentsView'
    ),
    '/accounting/sales-payments/create': loader(
      () => import('@/accounting/sales-payments/create/page'),
      'AccountingCreateSalesPaymentView'
    ),
    '/accounting/purchase-payments': loader(
      () => import('@/accounting/purchase-payments/page'),
      'AccountingPurchasePaymentsView'
    ),
    '/accounting/accounts-receivable': loader(() => import('@/accounting/accounts-receivable/page'), 'AccountsReceivablePage'),
    '/accounting/installments': loader(() => import('@/accounting/installments/page'), 'default'),
    '/accounting/expenses': loader(() => import('@/accounting/expenses/page'), 'ExpensesPage'),
    '/accounting/budgets': loader(() => import('@/accounting/budgets/page'), 'BudgetsPage'),
    '/accounting/budgets/vs-actual': loader(
      () => import('@/accounting/budgets/vs-actual/page'),
      'BudgetVsActualPage'
    ),
    '/accounting/accounts-payable': loader(() => import('@/accounting/accounts-payable/page'), 'AccountsPayablePage'),
    '/accounting/income': loader(() => import('@/accounting/income/page'), 'IncomePage'),
    '/accounting/journal-entries': loader(() => import('@/accounting/journal-entries/page'), 'JournalEntriesPage'),
    '/accounting/general-ledger': loader(() => import('@/accounting/general-ledger/page'), 'GeneralLedgerPage'),
    '/accounting/trial-balance': loader(() => import('@/accounting/trial-balance/page'), 'TrialBalancePage'),
    '/accounting/fixed-assets': loader(() => import('@/accounting/fixed-assets/page'), 'FixedAssetsPage'),
    '/accounting/loans-borrowings': loader(() => import('@/accounting/loans-borrowings/page'), 'LoansBorrowingsPage'),
    '/accounting/capital-equity': loader(() => import('@/accounting/capital-equity/page'), 'CapitalEquityPage'),
    '/accounting/cost-centers': loader(() => import('@/accounting/cost-centers/page'), 'AccountingCostCentersPage'),
    '/accounting/reports': loader(() => import('@/accounting/reports/page'), 'AccountingReportsPage'),
    '/accounting/profit-loss': loader(() => import('@/accounting/profit-loss/page'), 'ProfitLossPage'),
    '/accounting/balance-sheet': loader(() => import('@/accounting/balance-sheet/page'), 'BalanceSheetPage'),
    '/accounting/cash-flow': loader(() => import('@/accounting/cash-flow/page'), 'CashFlowPage'),
    '/accounting/aged-recievables': loader(() => import('@/accounting/aged-recievables/page'), 'AgedReceivablesPage'),
    '/accounting/fiscal-years': loader(() => import('@/accounting/fiscal-years/page'), 'FiscalYearsPage'),
  },
};

// ─── Warehouse ───────────────────────────────────────────────────────
export const WAREHOUSE_KEEP_ALIVE_ROUTES = [
  '/warehouse/dashboard',
  '/warehouse/products',
  '/warehouse/import',
  '/warehouse/categories',
  '/warehouse/brands',
  '/warehouse/suppliers',
  '/warehouse/stock-movement',
  '/warehouse/stock-ledger',
  '/warehouse/transfers',
  '/warehouse/locations',
  '/warehouse/customers',
  '/warehouse/inventory-valuation',
  '/warehouse/reports/stock-summary',
  '/warehouse/reports/low-stock',
  '/warehouse/reports/expiry',
  '/warehouse/product-settings',
] as const;

export const warehouseViewHostConfig: ModuleViewHostConfig = {
  routes: WAREHOUSE_KEEP_ALIVE_ROUTES,
  viewLoaders: {
    '/warehouse/dashboard': loader(() => import('@/warehouse/dashboard/page'), 'WarehouseDashboardPage'),
    '/warehouse/products': loader(() => import('@/warehouse/products/page'), 'ProductsPage'),
    '/warehouse/import': loader(() => import('@/warehouse/import/page'), 'InventoryImportPage'),
    '/warehouse/categories': loader(() => import('@/warehouse/categories/page'), 'CategoriesPage'),
    '/warehouse/brands': loader(() => import('@/warehouse/brands/page'), 'BrandsPage'),
    '/warehouse/suppliers': loader(() => import('@/warehouse/suppliers/page'), 'SuppliersPage'),
    '/warehouse/stock-movement': loader(() => import('@/warehouse/stock-movement/page'), 'StockMovementPage'),
    '/warehouse/stock-ledger': loader(() => import('@/warehouse/stock-ledger/page'), 'StockLedgerPage'),
    '/warehouse/transfers': loader(() => import('@/warehouse/transfers/page'), 'WarehouseTransfersPage'),
    '/warehouse/locations': loader(() => import('@/warehouse/locations/page'), 'LocationsPage'),
    '/warehouse/customers': loader(() => import('@/warehouse/customers/page'), 'CustomersPage'),
    '/warehouse/inventory-valuation': loader(() => import('@/warehouse/inventory-valuation/page'), 'InventoryValuationPage'),
    '/warehouse/reports/stock-summary': loader(() => import('@/warehouse/reports/stock-summary/page'), 'StockSummaryReportPage'),
    '/warehouse/reports/low-stock': loader(() => import('@/warehouse/reports/low-stock/page'), 'LowStockReportPage'),
    '/warehouse/reports/expiry': loader(() => import('@/warehouse/reports/expiry/page'), 'ExpiryReportPage'),
    '/warehouse/product-settings': loader(() => import('@/warehouse/product-settings/page'), 'ProductSettingsPage'),
  },
};

// ─── Purchases ───────────────────────────────────────────────────────
export const PURCHASES_KEEP_ALIVE_ROUTES = [
  '/purchases/dashboard',
  '/purchases/reports',
  '/purchases/products',
  '/purchases/requisitions',
  '/purchases/purchaseorder',
  '/purchases/suppliers',
  '/purchases/goodsRecieving',
  '/purchases/invoices',
  '/purchases/installments',
  '/purchases/payments',
  '/purchases/returns',
  '/purchases/credit-notes',
  '/purchases/refunds',
] as const;

export const purchasesViewHostConfig: ModuleViewHostConfig = {
  routes: PURCHASES_KEEP_ALIVE_ROUTES,
  viewLoaders: {
    '/purchases/dashboard': loader(() => import('@/purchases/dashboard/page'), 'PurchasesDashboardPage'),
    '/purchases/reports': loader(() => import('@/purchases/reports/page'), 'PurchaseReportsPage'),
    '/purchases/products': loader(() => import('@/purchases/products/page'), 'PurchasesProductsPage'),
    '/purchases/requisitions': loader(() => import('@/purchases/requisitions/page'), 'PurchaseRequisitionsPage'),
    '/purchases/purchaseorder': loader(() => import('@/purchases/purchaseorder/page'), 'PurchaseOrdersPage'),
    '/purchases/suppliers': loader(() => import('@/purchases/suppliers/page'), 'PurchasesSuppliersPage'),
    '/purchases/goodsRecieving': loader(() => import('@/purchases/goodsRecieving/page'), 'GoodsReceivingPage'),
    '/purchases/invoices': loader(() => import('@/purchases/invoices/page'), 'PurchaseInvoicesPage'),
    '/purchases/installments': loader(() => import('@/purchases/installments/page'), 'default'),
    '/purchases/payments': loader(() => import('@/purchases/payments/page'), 'PurchasePaymentsPage'),
    '/purchases/returns': loader(() => import('@/purchases/returns/page'), 'PurchaseReturnsPage'),
    '/purchases/credit-notes': loader(() => import('@/purchases/credit-notes/page'), 'PurchaseCreditNotesPage'),
    '/purchases/refunds': loader(() => import('@/purchases/refunds/page'), 'PurchaseRefundsPage'),
  },
};

// ─── Tax ─────────────────────────────────────────────────────────────
export const TAX_KEEP_ALIVE_ROUTES = [
  '/tax',
  '/tax/setup',
  '/tax/rates',
  '/tax/exemptions',
  '/tax/reports',
] as const;

export const taxViewHostConfig: ModuleViewHostConfig = {
  routes: TAX_KEEP_ALIVE_ROUTES,
  isKeepAliveRoute: (pathname) =>
    TAX_KEEP_ALIVE_ROUTES.some(
      (route) =>
        pathname === route ||
        (route !== '/tax' && pathname.startsWith(`${route}/`)),
    ),
  viewLoaders: {
    '/tax': loader(() => import('@/tax/page'), 'TaxOverviewPage'),
    '/tax/setup': loader(() => import('@/tax/setup/page'), 'TaxSetupPage'),
    '/tax/rates': loader(() => import('@/tax/rates/page'), 'TaxRatesPage'),
    '/tax/exemptions': loader(() => import('@/tax/exemptions/page'), 'TaxExemptionsPage'),
    '/tax/reports': loader(() => import('@/tax/reports/page'), 'TaxReportsPage'),
  },
};

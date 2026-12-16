'use client';

import Link from 'next/link';
import { ArrowUpRight, BarChart3, Boxes, ClipboardList, Settings2, Truck } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { usePermissions } from '@/lib/usePermissions';

type InventoryLink = {
  label: string;
  description: string;
  href: string;
  module?: string;
  page?: string;
  permission?: string;
  adminOnly?: boolean;
};

type InventorySection = {
  title: string;
  icon: LucideIcon;
  links: InventoryLink[];
};

const reportSection: InventorySection = {
  title: 'Stock Reports',
  icon: BarChart3,
  links: [
    {
      label: 'Stock Balance',
      description: 'On-hand, reserved and available qty by item and warehouse, with stock value at valuation rate.',
      href: '/warehouse/reports/stock-summary',
      page: 'stock-summary',
    },
    {
      label: 'Stock Ledger',
      description: 'Item-wise stock transactions with opening, receipts, issues and closing balance.',
      href: '/warehouse/stock-ledger',
      page: 'stock-movement',
    },
    {
      label: 'Stock Valuation',
      description: 'Current stock valued at cost, with selling value and margin by item.',
      href: '/warehouse/inventory-valuation',
      page: 'inventory-valuation',
    },
    {
      label: 'Item Shortage',
      description: 'Items at or below reorder / minimum stock level.',
      href: '/warehouse/reports/low-stock',
      page: 'low-stock',
    },
    {
      label: 'Batch Expiry',
      description: 'Batches nearing or past expiry date.',
      href: '/warehouse/reports/expiry',
      page: 'expiry',
    },
    {
      label: 'Write-Off Report',
      description: 'Posted stock losses by warehouse and reason.',
      href: '/warehouse/write-offs/reports',
      page: 'stock-movement',
    },
  ],
};

const workspaceSections: InventorySection[] = [
  {
    title: 'Items & Warehouses',
    icon: Boxes,
    links: [
      {
        label: 'Item',
        description: 'Create and maintain items (SKU, barcode, units, stock policy).',
        href: '/warehouse/products',
        page: 'products',
      },
      {
        label: 'Item Group',
        description: 'Organize items into groups and subgroups.',
        href: '/warehouse/categories',
        page: 'categories',
      },
      {
        label: 'Brand',
        description: 'Maintain brands used on items.',
        href: '/warehouse/brands',
        page: 'products',
      },
      {
        label: 'Warehouse',
        description: 'Warehouses / stores where stock is held.',
        href: '/warehouse/locations',
        adminOnly: true,
      },
      {
        label: 'Import Items',
        description: 'Bulk import items and opening stock.',
        href: '/warehouse/import',
        page: 'products',
      },
    ],
  },
  {
    title: 'Receive & Deliver',
    icon: Truck,
    links: [
      {
        label: 'Material Request',
        description: 'Request materials for purchase or internal issue.',
        href: '/purchases/requisitions',
        module: 'purchases',
        page: 'requisitions',
      },
      {
        label: 'Purchase Order',
        description: 'Ordered quantities before receipt.',
        href: '/purchases/purchaseorder',
        module: 'purchases',
        page: 'purchase-orders',
      },
      {
        label: 'Purchase Receipt',
        description: 'Confirm goods received against purchase orders.',
        href: '/purchases/goodsRecieving',
        module: 'purchases',
        page: 'goods-receiving',
      },
      {
        label: 'Delivery Note',
        description: 'Confirm quantities shipped to customers.',
        href: '/sales/deliveries',
        module: 'sales',
        page: 'deliveries',
      },
      {
        label: 'Purchase Return',
        description: 'Return goods to suppliers.',
        href: '/purchases/returns',
        module: 'purchases',
        page: 'purchase-returns',
      },
      {
        label: 'Sales Return',
        description: 'Receive goods returned by customers.',
        href: '/sales/returns',
        module: 'sales',
        page: 'sales-returns',
      },
      {
        label: 'Import Receipt',
        description: 'Post receipts for import shipments.',
        href: '/import/grn',
        module: 'import',
        permission: 'import.grn.view',
      },
      {
        label: 'Landed Cost',
        description: 'Allocate freight, duty and other costs onto item valuation.',
        href: '/import/landed-costs',
        module: 'import',
        permission: 'import.landed_costs.view',
      },
    ],
  },
  {
    title: 'Stock Transactions',
    icon: ClipboardList,
    links: [
      {
        label: 'Stock Entry',
        description: 'Material Receipt, Material Issue and opening balance.',
        href: '/warehouse/stock-movement',
        page: 'stock-movement',
      },
      {
        label: 'Stock Reconciliation',
        description: 'Set actual physical quantities (stock count / adjustment).',
        href: '/warehouse/stock-reconciliation',
        page: 'stock-movement',
      },
      {
        label: 'Material Transfer',
        description: 'Move stock between warehouses.',
        href: '/warehouse/transfers',
        page: 'stock-movement',
      },
      {
        label: 'Stock Write-Off',
        description: 'Post losses for damage, expiry or approved write-offs.',
        href: '/warehouse/write-offs',
        page: 'stock-movement',
      },
      {
        label: 'Production Order',
        description: 'Issue materials and receive finished goods.',
        href: '/manufacturing/production/orders',
        module: 'manufacturing',
      },
      {
        label: 'Point of Sale',
        description: 'Retail sales and returns that update stock.',
        href: '/pos',
        module: 'pos',
      },
    ],
  },
  reportSection,
  {
    title: 'Setup',
    icon: Settings2,
    links: [
      {
        label: 'Stock Settings',
        description: 'Item field lists, defaults and stock masters.',
        href: '/warehouse/product-settings',
        page: 'settings',
      },
      {
        label: 'Units of Measure',
        description: 'UOM used for buying, stocking and selling.',
        href: '/settings/units',
        module: 'settings',
        adminOnly: true,
      },
      {
        label: 'Suppliers',
        description: 'Supplier masters used with purchase receipts.',
        href: '/warehouse/suppliers',
        page: 'suppliers',
      },
      {
        label: 'Customers',
        description: 'Customer masters used with deliveries.',
        href: '/warehouse/customers',
        page: 'customers',
      },
    ],
  },
];

export default function InventoryDirectory({ reportsOnly = false }: { reportsOnly?: boolean }) {
  const { isAdmin, hasModuleAccess, hasSubPageAccess, can, loading } = usePermissions();
  const sections = (reportsOnly ? [reportSection] : workspaceSections)
    .map((section) => ({
      ...section,
      links: section.links.filter((link) => {
        if (isAdmin) return true;
        if (link.adminOnly) return false;
        const moduleKey = link.module || 'warehouse';
        if (link.permission) return can(link.permission);
        return link.page ? hasSubPageAccess(moduleKey, link.page) : hasModuleAccess(moduleKey);
      }),
    }))
    .filter((section) => section.links.length > 0);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            {reportsOnly ? 'Stock Reports' : 'Stock'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {reportsOnly
              ? 'Stock balance, ledger, valuation and shortage reports.'
              : 'Items, warehouses, stock entries, receipts, deliveries and reports.'}
          </p>
        </div>
        {!reportsOnly && (isAdmin || hasSubPageAccess('warehouse', 'dashboard')) && (
          <Link
            href="/warehouse/dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-[#014582] hover:border-blue-300"
          >
            Dashboard <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        )}
      </header>

      {loading && sections.length === 0 ? (
        <p role="status" className="text-sm text-slate-600">
          Loading stock access…
        </p>
      ) : sections.length === 0 ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          No stock pages are available for your role.
        </p>
      ) : (
        <div className="space-y-8">
          {sections.map((section) => {
            const Icon = section.icon;
            return (
              <section key={section.title} className="space-y-3">
                <div className="flex items-center gap-2">
                  <Icon className="size-4 text-[#014582]" aria-hidden />
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                    {section.title}
                  </h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {section.links.map((link) => (
                    <Link
                      key={link.href + link.label}
                      href={link.href}
                      className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:border-[#014582]/40 hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-slate-900 group-hover:text-[#014582]">
                          {link.label}
                        </p>
                        <ArrowUpRight className="size-4 shrink-0 text-slate-300 group-hover:text-[#014582]" />
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{link.description}</p>
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

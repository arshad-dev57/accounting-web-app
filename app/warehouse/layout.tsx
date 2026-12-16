'use client';

export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Truck,
  LayoutDashboard,
  Package,
  Users,
  Settings,
  HelpCircle,
  ChevronRight,
  LogOut,
  Home,
  Building2,
  Warehouse,
  FolderTree,
  CreditCard,
  ArrowLeftRight,
  Wallet,
  BarChart3,
  AlertTriangle,
  CalendarClock,
  Upload,
  Trash2,
  Award,
  BookOpen,
  ClipboardList,
} from 'lucide-react';
import { usePermissions } from '../../lib/usePermissions';
import { SUBSCRIPTION_PURCHASE_UI_ENABLED } from '../../lib/subscription-ui';
import LocationSelect from '../../components/LocationSelect';
import { BrandHeader } from '../../components/BrandHeader';
import { CollapsibleSidebar } from '../../components/CollapsibleSidebar';
import { ModuleChrome } from '../../components/ModuleChrome';
import type { ModuleTopNavGroup } from '../../components/ModuleTopNav';
import { performLogout } from '../../lib/auth-logout';
import { FiscalYearProvider } from '../../lib/fiscal-year-context';
import { LocationProvider } from '../../lib/location-context';
import { useSidebarCollapsed } from '../../lib/sidebar-collapse';
import ModuleViewHost from '../../components/ModuleViewHost';
import { warehouseViewHostConfig } from '../../lib/module-view-host/registries';
import { keepAliveNavProps } from '../../lib/module-view-host/nav-props';
import {
  crossModuleNavProps,
  moduleEntryHref,
} from '../../lib/module-view-host/cross-module-nav';

type NavItem = {
  icon: React.ReactNode;
  label: string;
  path: string;
  /** warehouse sub-page permission, or '*' */
  permission: string;
  /** For cross-module links (purchases / sales / import) */
  moduleAccess?: string;
};

type NavSection = {
  title: string;
  items: NavItem[];
};

/**
 * Stock module navigation — Item → Transactions → Reports → Setup.
 * Labels match standard inventory ERP terminology (no third-party product names).
 */
function useInventoryNavSections(): NavSection[] {
  return [
    {
      title: 'Stock',
      items: [
        { icon: <LayoutDashboard className="w-5 h-5" />, label: 'Dashboard', path: '/warehouse/dashboard', permission: 'dashboard' },
      ],
    },
    {
      title: 'Items',
      items: [
        // Keys match RBAC catalog: inventory.products / categories / warehouses / import / product_settings
        { icon: <Package className="w-5 h-5" />, label: 'Item', path: '/warehouse/products', permission: 'products' },
        { icon: <FolderTree className="w-5 h-5" />, label: 'Item Group', path: '/warehouse/categories', permission: 'categories' },
        { icon: <Award className="w-5 h-5" />, label: 'Brand', path: '/warehouse/brands', permission: 'product_settings' },
        { icon: <Warehouse className="w-5 h-5" />, label: 'Warehouse', path: '/warehouse/locations', permission: 'warehouses' },
        { icon: <Upload className="w-5 h-5" />, label: 'Import Items', path: '/warehouse/import', permission: 'import' },
      ],
    },
    {
      title: 'Transactions',
      items: [
        { icon: <ClipboardList className="w-5 h-5" />, label: 'Stock Entry', path: '/warehouse/stock-movement', permission: 'stock' },
        { icon: <ArrowLeftRight className="w-5 h-5" />, label: 'Material Transfer', path: '/warehouse/transfers', permission: 'transfers' },
        { icon: <Trash2 className="w-5 h-5" />, label: 'Stock Write-Off', path: '/warehouse/write-offs', permission: 'write_offs' },
      ],
    },
    {
      title: 'Stock Reports',
      items: [
        { icon: <BookOpen className="w-5 h-5" />, label: 'Stock Ledger', path: '/warehouse/stock-ledger', permission: 'stock' },
        { icon: <BarChart3 className="w-5 h-5" />, label: 'Stock Balance', path: '/warehouse/reports/stock-summary', permission: 'reports' },
        { icon: <Wallet className="w-5 h-5" />, label: 'Stock Valuation', path: '/warehouse/inventory-valuation', permission: 'inventory_valuation' },
        { icon: <AlertTriangle className="w-5 h-5" />, label: 'Item Shortage', path: '/warehouse/reports/low-stock', permission: 'reports' },
        { icon: <CalendarClock className="w-5 h-5" />, label: 'Batch Expiry', path: '/warehouse/reports/expiry', permission: 'reports' },
      ],
    },
    {
      title: 'Setup',
      items: [
        { icon: <Settings className="w-5 h-5" />, label: 'Units of Measure', path: '/settings/units', permission: 'product_settings' },
        { icon: <Users className="w-5 h-5" />, label: 'Suppliers', path: '/warehouse/suppliers', permission: 'suppliers' },
        { icon: <Users className="w-5 h-5" />, label: 'Customers', path: '/warehouse/customers', permission: 'customers' },
        { icon: <CreditCard className="w-5 h-5" />, label: 'Subscription Plans', path: '/plans', permission: '*' },
      ],
    },
  ];
}

function pathIsWarehouse(path: string) {
  return path.startsWith('/warehouse');
}

function useWarehouseTopGroups(): ModuleTopNavGroup[] {
  const { hasSubPageAccess, hasModuleAccess, isAdmin } = usePermissions();
  const sections = useInventoryNavSections();

  return sections
    .map((section) => {
      const items = section.items
        .filter((item) => {
          if (item.path === '/plans') return isAdmin && SUBSCRIPTION_PURCHASE_UI_ENABLED;
          if (item.moduleAccess) {
            return isAdmin || hasModuleAccess(item.moduleAccess);
          }
          return item.permission === '*' || isAdmin || hasSubPageAccess('warehouse', item.permission);
        })
        .map((item) => ({
          label: item.label,
          href: item.path,
          keepAliveProps: pathIsWarehouse(item.path)
            ? keepAliveNavProps(warehouseViewHostConfig, item.path)
            : crossModuleNavProps(item.path),
        }));
      return { label: section.title, items };
    })
    .filter((g) => g.items.length > 0);
}

function WarehouseSidebar() {
  const pathname = usePathname();
  const { collapsed } = useSidebarCollapsed();
  const { hasSubPageAccess, hasModuleAccess, isAdmin } = usePermissions();
  const sections = useInventoryNavSections();

  const mainMenuItems = [
    { icon: <Home className="w-5 h-5" />, label: 'Main Dashboard', path: '/dashboard' },
    { icon: <Building2 className="w-5 h-5" />, label: 'Accounting', path: '/accounting/dashboard' },
    { icon: <Users className="w-5 h-5 text-emerald-400" />, label: 'CRM & Leads', path: '/crm/dashboard' },
  ];

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(`${path}/`);

  const filterItem = (item: NavItem) => {
    if (item.path === '/plans') return isAdmin && SUBSCRIPTION_PURCHASE_UI_ENABLED;
    if (item.moduleAccess) return isAdmin || hasModuleAccess(item.moduleAccess);
    return item.permission === '*' || isAdmin || hasSubPageAccess('warehouse', item.permission);
  };

  const filteredMainMenuItems = mainMenuItems.filter((item) => {
    if (item.path === '/dashboard') return true;
    if (item.path === '/accounting/dashboard') return isAdmin || hasModuleAccess('accounting');
    if (item.path === '/crm/dashboard') return isAdmin || hasModuleAccess('crm') || hasModuleAccess('sales');
    return true;
  });

  return (
    <CollapsibleSidebar expandedClassName="w-56" expandedWidth={224}>
      <BrandHeader subtitle="Stock" />

      <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar">
        {sections.map((section) => {
          const items = section.items.filter(filterItem);
          if (!items.length) return null;
          return (
            <div key={section.title} className="mb-3">
              {!collapsed && (
                <p className="px-2 text-[10px] font-semibold text-white/30 tracking-wider mb-1.5 sidebar-expanded-only">
                  {section.title.toUpperCase()}
                </p>
              )}
              {items.map((item) => {
                const warehouseLink = pathIsWarehouse(item.path);
                const href = warehouseLink ? item.path : moduleEntryHref(item.path);
                const navProps = warehouseLink
                  ? keepAliveNavProps(warehouseViewHostConfig, item.path)
                  : crossModuleNavProps(item.path);
                return (
                  <Link
                    key={`${item.label}-${item.path}`}
                    href={href}
                    title={item.label}
                    {...navProps}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-all duration-200 group
                      ${isActive(item.path)
                        ? 'bg-[#014582] text-white shadow-md shadow-[#014582]/30'
                        : 'text-white/60 hover:text-white hover:bg-white/5'
                      }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className={isActive(item.path) ? 'text-white' : 'text-white/40'}>
                        {item.icon}
                      </span>
                      <span className="text-sm font-medium sidebar-expanded-only">{item.label}</span>
                    </div>
                    {isActive(item.path) && !collapsed && (
                      <ChevronRight className="w-4 h-4 text-white sidebar-expanded-only" />
                    )}
                  </Link>
                );
              })}
            </div>
          );
        })}

        <div className="my-4 border-t border-white/10" />

        {!collapsed && (
          <p className="px-2 text-[10px] font-semibold text-white/30 tracking-wider mb-3 sidebar-expanded-only">
            MAIN MENU
          </p>
        )}
        <Link
          href={moduleEntryHref('/distributor/dashboard')}
          title="Distributor Hub"
          {...crossModuleNavProps('/distributor/dashboard')}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 text-white/70 hover:text-white hover:bg-white/5 font-semibold text-amber-400"
        >
          <Truck className="w-5 h-5 text-amber-400" />
          <span className="text-sm font-medium sidebar-expanded-only">Distributor Hub</span>
        </Link>

        {filteredMainMenuItems.map((item) => (
          <Link
            key={item.path}
            href={moduleEntryHref(item.path)}
            title={item.label}
            {...crossModuleNavProps(item.path)}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all duration-200 text-white/40 hover:text-white hover:bg-white/5"
          >
            {item.icon}
            <span className="text-sm font-medium sidebar-expanded-only">{item.label}</span>
          </Link>
        ))}
      </div>

      <div className="px-3 pb-4 flex-shrink-0">
        {!collapsed && (
          <div className="p-4 bg-[#014582]/10 rounded-xl border border-[#014582]/20 sidebar-help sidebar-expanded-only">
            <HelpCircle className="w-5 h-5 text-white mb-2" />
            <p className="text-sm font-semibold text-white">Need Help?</p>
            <p className="text-xs text-white/40">Contact our support team</p>
          </div>
        )}

        <button
          type="button"
          title="Logout"
          onClick={() => void performLogout()}
          className="w-full flex items-center gap-3 px-3 py-2.5 mt-3 text-white/40 hover:text-white/60 hover:bg-white/5 rounded-lg transition-all"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-sm font-medium sidebar-expanded-only">Logout</span>
        </button>
      </div>
    </CollapsibleSidebar>
  );
}

function WarehouseLayoutInner({ children }: { children: React.ReactNode }) {
  const topGroups = useWarehouseTopGroups();
  return (
    <ModuleChrome
      title="Stock"
      icon={<Warehouse className="w-5 h-5 text-[#014582]" />}
      sidebar={<WarehouseSidebar />}
      topGroups={topGroups}
      headerRightExtra={<LocationSelect entityLabel="Warehouse" />}
      contentClassName="flex-1 p-6"
    >
      <ModuleViewHost config={warehouseViewHostConfig}>
        {children}
      </ModuleViewHost>
    </ModuleChrome>
  );
}

export default function WarehouseLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <FiscalYearProvider>
      <LocationProvider allowAll allowAllUsers>
        <WarehouseLayoutInner>{children}</WarehouseLayoutInner>
      </LocationProvider>
    </FiscalYearProvider>
  );
}

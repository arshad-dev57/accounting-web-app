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
} from 'lucide-react';
import { usePermissions } from '../../lib/usePermissions';
import { SUBSCRIPTION_PURCHASE_UI_ENABLED } from '../../lib/subscription-ui';
import ProfileDropdown from '../../components/ProfileDropdown';
import LocationSelect from '../../components/LocationSelect';
import { BrandHeader, TopBarBrand } from '../../components/BrandHeader';
import { CollapsibleSidebar } from '../../components/CollapsibleSidebar';
import { ModuleChrome } from '../../components/ModuleChrome';
import type { ModuleTopNavGroup } from '../../components/ModuleTopNav';
import AppBreadcrumbs from '../../components/AppBreadcrumbs';
import GlobalSearch from '../../components/GlobalSearch';
import NotificationDropdown from '../../components/NotificationDropdown';
import { performLogout } from '../../lib/auth-logout';
import { FiscalYearProvider } from '../../lib/fiscal-year-context';
import { LocationProvider } from '../../lib/location-context';
import { useSidebarCollapsed } from '../../lib/sidebar-collapse';
import ModuleViewHost from '../../components/ModuleViewHost';
import {
  warehouseViewHostConfig,
} from '../../lib/module-view-host/registries';
import { keepAliveNavProps } from '../../lib/module-view-host/nav-props';
import {
  crossModuleNavProps,
  moduleEntryHref,
} from '../../lib/module-view-host/cross-module-nav';

// ============================================================
// WAREHOUSE SIDEBAR
// ============================================================

function useWarehouseTopGroups(): ModuleTopNavGroup[] {
  const { hasSubPageAccess, isAdmin } = usePermissions();
  const menuItems = [
    { label: 'Dashboard', path: '/warehouse/dashboard', permission: 'dashboard' },
    { label: 'Products', path: '/warehouse/products', permission: 'products' },
    { label: 'Import Inventory', path: '/warehouse/import', permission: 'products' },
    { label: 'Categories', path: '/warehouse/categories', permission: 'categories' },
    { label: 'Brands', path: '/warehouse/brands', permission: 'products' },
    { label: 'Suppliers', path: '/warehouse/suppliers', permission: 'suppliers' },
    { label: 'Stock Movement', path: '/warehouse/stock-movement', permission: 'stock-movement' },
    { label: 'Product Transfer', path: '/warehouse/transfers', permission: 'stock-movement' },
    { label: 'Stock Write-Offs', path: '/warehouse/write-offs', permission: 'stock-movement' },
    { label: 'Warehouses', path: '/warehouse/locations', permission: 'products' },
    { label: 'Customers', path: '/warehouse/customers', permission: 'customers' },
    { label: 'Inventory Valuation', path: '/warehouse/inventory-valuation', permission: 'inventory-valuation' },
    { label: 'Stock Ledger', path: '/warehouse/stock-ledger', permission: 'stock-movement' },
    { label: 'Stock Summary', path: '/warehouse/reports/stock-summary', permission: 'stock-summary' },
    { label: 'Low Stock Report', path: '/warehouse/reports/low-stock', permission: 'low-stock' },
    { label: 'Expiry Report', path: '/warehouse/reports/expiry', permission: 'expiry' },
    { label: 'Tax Compliance', path: '/tax', permission: 'settings' },
    { label: 'Settings', path: '/warehouse/product-settings', permission: 'settings' },
  ];
  const items = menuItems.filter((p) => isAdmin || hasSubPageAccess('warehouse', p.permission) || p.permission === '*');
  return [{ label: 'Inventory', items: items.map((p) => ({ label: p.label, href: p.path, keepAliveProps: keepAliveNavProps(warehouseViewHostConfig, p.path) })) }];
}

function WarehouseSidebar() {
  const pathname = usePathname();
  const { collapsed } = useSidebarCollapsed();
  const { hasSubPageAccess, hasModuleAccess, isAdmin } = usePermissions();

  const menuItems = [
    { icon: <LayoutDashboard className="w-5 h-5" />, label: 'Dashboard', path: '/warehouse/dashboard', permission: 'dashboard' },
    { icon: <Package className="w-5 h-5" />, label: 'Products', path: '/warehouse/products', permission: 'products' },
    { icon: <Upload className="w-5 h-5" />, label: 'Import Inventory', path: '/warehouse/import', permission: 'products' },
    { icon: <FolderTree className="w-5 h-5" />, label: 'Categories', path: '/warehouse/categories', permission: 'categories' },
    { icon: <Award className="w-5 h-5" />, label: 'Brands', path: '/warehouse/brands', permission: 'products' },
    { icon: <Users className="w-5 h-5" />, label: 'Suppliers', path: '/warehouse/suppliers', permission: 'suppliers' },
    { icon: <ArrowLeftRight className="w-5 h-5" />, label: 'Stock Movement', path: '/warehouse/stock-movement', permission: 'stock-movement' },
    { icon: <ArrowLeftRight className="w-5 h-5" />, label: 'Product Transfer', path: '/warehouse/transfers', permission: 'stock-movement' },
    { icon: <Trash2 className="w-5 h-5" />, label: 'Stock Write-Offs', path: '/warehouse/write-offs', permission: 'stock-movement' },
    { icon: <Warehouse className="w-5 h-5" />, label: 'Warehouses', path: '/warehouse/locations', permission: 'products' },
    { icon: <Users className="w-5 h-5" />, label: 'Customers', path: '/warehouse/customers', permission: 'customers' },
    { icon: <Wallet className="w-5 h-5" />, label: 'Inventory Valuation', path: '/warehouse/inventory-valuation', permission: 'inventory-valuation' },
    { icon: <BookOpen className="w-5 h-5" />, label: 'Stock Ledger', path: '/warehouse/stock-ledger', permission: 'stock-movement' },
    { icon: <BarChart3 className="w-5 h-5" />, label: 'Stock Summary', path: '/warehouse/reports/stock-summary', permission: 'stock-summary' },
    { icon: <AlertTriangle className="w-5 h-5" />, label: 'Low Stock Report', path: '/warehouse/reports/low-stock', permission: 'low-stock' },
    { icon: <CalendarClock className="w-5 h-5" />, label: 'Expiry Report', path: '/warehouse/reports/expiry', permission: 'expiry' },
    { icon: <Settings className="w-5 h-5" />, label: 'Tax Compliance', path: '/tax', permission: 'settings' },
    { icon: <Settings className="w-5 h-5" />, label: 'Settings', path: '/warehouse/product-settings', permission: 'settings' },
    { icon: <CreditCard className="w-5 h-5" />, label: 'Subscription Plans', path: '/plans', permission: '*' },
  ];

  const mainMenuItems = [
    { icon: <Home className="w-5 h-5" />, label: 'Main Dashboard', path: '/dashboard' },
    { icon: <Building2 className="w-5 h-5" />, label: 'Accounting', path: '/accounting/dashboard' },
    { icon: <Users className="w-5 h-5 text-emerald-400" />, label: 'CRM & Leads', path: '/crm/dashboard' },
  ];

  const isActive = (path: string) =>
    pathname === path || pathname.startsWith(`${path}/`);

  // Filter menu items based on permissions
  const filteredMenuItems = menuItems.filter(item => {
    if (item.path === '/plans') return isAdmin && SUBSCRIPTION_PURCHASE_UI_ENABLED;
    if (item.path === '/warehouse/locations') return isAdmin;
    return item.permission === '*' || isAdmin || hasSubPageAccess('warehouse', item.permission);
  });

  const filteredMainMenuItems = mainMenuItems.filter(item => {
    if (item.path === '/dashboard') return true;
    if (item.path === '/accounting/dashboard') return isAdmin || hasModuleAccess('accounting');
    if (item.path === '/crm/dashboard') return isAdmin || hasModuleAccess('crm') || hasModuleAccess('sales');
    return true;
  });

  return (
    <CollapsibleSidebar expandedClassName="w-56" expandedWidth={224}>
      <BrandHeader subtitle="Inventory Module" />

      {/* Menu Items */}
      <div className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar">
        {!collapsed && (
          <p className="px-2 text-[10px] font-semibold text-white/30 tracking-wider mb-3 sidebar-expanded-only">
            INVENTORY MENU
          </p>
        )}
        
        {filteredMenuItems.map((item) => (
          <Link
            key={item.path}
            href={item.path}
            title={item.label}
            {...keepAliveNavProps(warehouseViewHostConfig, item.path)}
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
        ))}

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

      {/* Bottom Section */}
      <div className="px-3 pb-4 flex-shrink-0">
        {isAdmin && SUBSCRIPTION_PURCHASE_UI_ENABLED && (
          <Link
            href="/plans"
            title="Subscription Plans"
            className="w-full flex items-center gap-3 px-3 py-2.5 mb-2 rounded-lg transition-all text-white/60 hover:text-white hover:bg-white/5"
          >
            <CreditCard className="w-5 h-5" />
            <span className="text-sm font-medium sidebar-expanded-only">Subscription Plans</span>
          </Link>
        )}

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
      title="Inventory Management"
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

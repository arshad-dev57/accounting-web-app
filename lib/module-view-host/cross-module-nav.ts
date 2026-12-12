import { preloadModuleView } from '../../components/ModuleViewHost';
import type { ModuleViewHostConfig } from '../../components/ModuleViewHost';
import {
  accountingViewHostConfig,
  purchasesViewHostConfig,
  salesViewHostConfig,
  taxViewHostConfig,
  warehouseViewHostConfig,
} from './registries';

/**
 * Soft-nav + hover-preload for MAIN MENU cross-module links.
 * Uses data-keep-alive-nav so HostingerNavFix does not force a full page reload.
 */

type SoftNavProps = {
  'data-keep-alive-nav': '';
  scroll: false;
  prefetch: true;
  onMouseEnter?: () => void;
  onFocus?: () => void;
};

const ENTRY_LOADERS: Record<string, { config: ModuleViewHostConfig; path: string }> = {
  '/sales/dashboard': { config: salesViewHostConfig, path: '/sales/dashboard' },
  '/accounting/dashboard': {
    config: accountingViewHostConfig,
    path: '/accounting/dashboard',
  },
  '/purchases/dashboard': {
    config: purchasesViewHostConfig,
    path: '/purchases/dashboard',
  },
  '/warehouse/dashboard': {
    config: warehouseViewHostConfig,
    path: '/warehouse/dashboard',
  },
  '/tax': { config: taxViewHostConfig, path: '/tax' },
};

/** Canonical entry href (avoids /purchases → redirect hop). */
export function moduleEntryHref(href: string): string {
  if (href === '/purchases') return '/purchases/dashboard';
  return href;
}

export function crossModuleNavProps(href: string): SoftNavProps {
  const path = moduleEntryHref(href);
  const entry = ENTRY_LOADERS[path];
  const preload = () => {
    if (entry) preloadModuleView(entry.config, entry.path);
  };
  return {
    'data-keep-alive-nav': '',
    scroll: false,
    prefetch: true,
    onMouseEnter: preload,
    onFocus: preload,
  };
}

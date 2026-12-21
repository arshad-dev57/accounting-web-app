'use client';

import React, { Suspense, useCallback, useLayoutEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MfgPaneReadyProvider } from '@/lib/mfg-pane';
import MfgWorkspaceHomePage from './[workspace]/page';
import MfgWorkspaceDashboardPage from './[workspace]/dashboard/page';
import MfgDocumentListPage from './[workspace]/[document]/page';
import MfgReportPage from './[workspace]/report/[report]/page';
import ShopFloorPage from './[workspace]/shop-floor/page';

const SKIP_DOCUMENTS = new Set(['shop-floor', 'bom-comparison-tool', 'production-capacity', 'weaving', 'guide']);
const RESERVED_SEGMENTS = new Set([
  'dashboard',
  'weaving',
  'guide',
  'settings',
  'production',
  'master',
  'planning',
  'materials',
  'quality',
  'maintenance',
  'subcontracting',
  'costing',
  'reports',
  'textile'
]);

type Pane =
  | { path: string; kind: 'home'; workspace: string }
  | { path: string; kind: 'dashboard'; workspace: string }
  | { path: string; kind: 'shop-floor'; workspace: string }
  | { path: string; kind: 'list'; workspace: string; document: string }
  | { path: string; kind: 'report'; workspace: string; report: string };

function parsePane(pathname: string): Pane | null {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[0] !== 'manufacturing' || parts.length < 2) return null;
  const workspace = parts[1];
  if (RESERVED_SEGMENTS.has(workspace)) return null;
  if (parts.length === 2) return { path: pathname, kind: 'home', workspace };
  if (parts.length === 3 && parts[2] === 'dashboard') return { path: pathname, kind: 'dashboard', workspace };
  if (parts.length === 3 && parts[2] === 'shop-floor') return { path: pathname, kind: 'shop-floor', workspace };
  if (parts.length === 3 && !SKIP_DOCUMENTS.has(parts[2])) {
    return { path: pathname, kind: 'list', workspace, document: parts[2] };
  }
  if (parts.length === 4 && parts[2] === 'report' && parts[3]) {
    return { path: pathname, kind: 'report', workspace, report: parts[3] };
  }
  return null;
}

function PaneView({ pane }: { pane: Pane }) {
  if (pane.kind === 'home') return <MfgWorkspaceHomePage workspaceSlug={pane.workspace} paneKey={pane.path} />;
  if (pane.kind === 'dashboard') return <MfgWorkspaceDashboardPage workspaceSlug={pane.workspace} paneKey={pane.path} />;
  if (pane.kind === 'shop-floor') return <ShopFloorPage workspaceSlug={pane.workspace} paneKey={pane.path} />;
  if (pane.kind === 'report') {
    return <MfgReportPage workspaceSlug={pane.workspace} reportName={pane.report} paneKey={pane.path} />;
  }
  return <MfgDocumentListPage workspaceSlug={pane.workspace} resource={pane.document} paneKey={pane.path} />;
}

/**
 * Keeps visited manufacturing screens mounted. A sidebar change stays on the
 * current screen until the next one has loaded, then swaps once — no Loading flash.
 */
export function MfgPaneHost({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '';
  const current = parsePane(pathname);
  const [visited, setVisited] = useState<Pane[]>([]);
  const [ready, setReady] = useState<Record<string, true>>({});
  const [hold, setHold] = useState<string | null>(null);

  const mark = useCallback((key: string) => {
    setReady((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
  }, []);

  useLayoutEffect(() => {
    const pane = parsePane(pathname);
    if (!pane) {
      setHold(null);
      return;
    }
    setVisited((prev) => (prev.some((item) => item.path === pane.path) ? prev : [...prev, pane]));
    if (ready[pathname]) setHold(pathname);
  }, [pathname, ready]);

  const panes = current && !visited.some((pane) => pane.path === current.path) ? [...visited, current] : visited;
  const activePath = !current ? null : ready[pathname] ? pathname : hold || pathname;

  return (
    <MfgPaneReadyProvider mark={mark}>
      {panes.map((pane) => (
        <div key={pane.path} hidden={pane.path !== activePath}>
          <Suspense fallback={null}>
            <PaneView pane={pane} />
          </Suspense>
        </div>
      ))}
      {activePath ? null : children}
    </MfgPaneReadyProvider>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  Factory,
  Gauge,
  Package,
  RefreshCcw,
  Layers,
  Timer,
} from 'lucide-react';
import { useMfgNav } from '@/lib/mfg-nav-context';
import { useMfgPaneReady } from '@/lib/mfg-pane';
import {
  emptyDashboard,
  manufacturingDashboardService,
  type MfgDashboardData,
} from '@/lib/manufacturing-service';
import { DashboardCharts } from '@/manufacturing/_components/DashboardCharts';
import {
  MfgCard,
  MfgPage,
  MfgPageHeader,
  MfgStatCard,
  MFG_COLORS,
} from '@/manufacturing/ui';

function fmt(n: number | undefined | null) {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1000) return v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export default function MfgWorkspaceDashboardPage({
  workspaceSlug: workspaceProp,
  paneKey = '',
}: {
  workspaceSlug?: string;
  paneKey?: string;
} = {}) {
  const params = useParams<{ workspace: string }>();
  const slug = workspaceProp ?? params?.workspace ?? '';
  const { workspace: workspaceOf } = useMfgNav();
  const ws = useMemo(() => workspaceOf(slug), [workspaceOf, slug]);

  const [data, setData] = useState<MfgDashboardData>(emptyDashboard());
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useMfgPaneReady(paneKey, !loading);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const dash = await manufacturingDashboardService.get();
      setData(dash);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load manufacturing dashboard');
      setData(emptyDashboard());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!ws) {
    return (
      <MfgPage>
        <MfgCard title="Unknown workspace">
          <p className="flex items-start gap-2 text-sm text-[#1A1A2E]">
            <CircleAlert className="w-4 h-4 text-[#F39C12] mt-0.5" />
            <span>{slug} is not a Manufacturing workspace.</span>
          </p>
        </MfgCard>
      </MfgPage>
    );
  }

  const k = data.kpis || {};

  return (
    <MfgPage wide>
      <MfgPageHeader
        title={`${ws.label} Dashboard`}
        subtitle="Live production, materials, quality & machine analytics"
        icon={<Factory className="w-5 h-5 text-white" />}
        actions={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-[11px] font-bold text-white hover:bg-white/25"
          >
            <RefreshCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        }
      />

      {error && (
        <div className="rounded-xl border border-[#E74C3C]/30 bg-[#E74C3C]/5 px-4 py-3 text-xs font-semibold text-[#E74C3C]">
          {error}
        </div>
      )}

      {/* KPI strip — Power BI style tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        <MfgStatCard
          label="Today Output"
          value={fmt(k.productionToday)}
          icon={Activity}
          color={MFG_COLORS.accent}
          hint="Produced today"
        />
        <MfgStatCard
          label="Month Output"
          value={fmt(k.productionMonth)}
          icon={Package}
          color={MFG_COLORS.primary}
          hint="Produced this month"
        />
        <MfgStatCard
          label="Open Orders"
          value={fmt(k.openWorkOrders ?? k.pendingOrders)}
          icon={ClipboardList}
          color={MFG_COLORS.warning}
          hint={`${fmt(k.inProgress)} in progress`}
        />
        <MfgStatCard
          label="Efficiency"
          value={`${fmt(k.productionEfficiency)}%`}
          icon={Gauge}
          color={MFG_COLORS.success}
          hint={`Yield ${fmt(k.yield)}%`}
        />
        <MfgStatCard
          label="Material Shortage"
          value={fmt(k.materialShortage)}
          icon={AlertTriangle}
          color={MFG_COLORS.danger}
          hint="Components short"
        />
        <MfgStatCard
          label="Quality Fail"
          value={fmt(k.qualityRejections)}
          icon={CheckCircle2}
          color={MFG_COLORS.purple}
          hint={`Scrap ${fmt(k.scrap)}`}
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MfgStatCard
          label="Planned Qty"
          value={fmt(k.plannedProduction)}
          icon={Layers}
          color={MFG_COLORS.primary}
        />
        <MfgStatCard
          label="Actual Qty"
          value={fmt(k.actualProduction)}
          icon={Factory}
          color={MFG_COLORS.accent}
        />
        <MfgStatCard
          label="WIP Qty"
          value={fmt(k.wipQty)}
          icon={Timer}
          color={MFG_COLORS.warning}
        />
        <MfgStatCard
          label="Capacity Util."
          value={`${fmt(k.capacityUtilization)}%`}
          icon={Gauge}
          color={MFG_COLORS.success}
        />
      </div>

      {loading && !data.production.daily?.length && !data.production.byProduct?.length ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-72 rounded-2xl border border-[#DDE4EE] bg-white animate-pulse"
            />
          ))}
        </div>
      ) : (
        <DashboardCharts
          prod={data.production}
          mat={data.materials}
          qual={data.quality}
          mach={data.machines}
        />
      )}

      {/* Recent production orders table */}
      {data.productionOrders?.length > 0 && (
        <MfgCard title="Recent Production Orders">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDE4EE] text-[10px] uppercase tracking-wider text-[#7A8FA6]">
                  <th className="py-2 pr-3 font-bold">Order</th>
                  <th className="py-2 pr-3 font-bold">Product</th>
                  <th className="py-2 pr-3 font-bold text-right">Planned</th>
                  <th className="py-2 pr-3 font-bold text-right">Produced</th>
                  <th className="py-2 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.productionOrders.slice(0, 12).map((o: any) => (
                  <tr key={o.id || o.orderNumber} className="border-b border-[#EDF1F7] last:border-0">
                    <td className="py-2.5 pr-3 font-semibold text-[#014582]">
                      {o.orderNumber || o.documentNumber || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-[#1A1A2E]">{o.productName || '—'}</td>
                    <td className="py-2.5 pr-3 text-right font-medium">{fmt(o.plannedQuantity)}</td>
                    <td className="py-2.5 pr-3 text-right font-medium">
                      {fmt(o.producedQuantity ?? o.goodQuantity)}
                    </td>
                    <td className="py-2.5">
                      <span className="inline-flex rounded-md bg-[#F4F7FB] px-2 py-0.5 text-[10px] font-bold text-[#52677E]">
                        {o.status || '—'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </MfgCard>
      )}
    </MfgPage>
  );
}

'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Gauge, Plus, RefreshCcw, Trash2 } from 'lucide-react';
import { HRCard, HRPage, HRTable, HRTableCell, HRTableRow } from '@/hr/ui';
import { apiClient } from '@/lib/api-client';
import { useMfgPaneReady } from '@/lib/mfg-pane';

type Scenario = 'overview' | 'item' | 'plan' | 'mix' | 'whatif';

type LocationRow = { id: string; name: string; code: string; isDefault?: boolean };
type BomOption = {
  id: string;
  bomNumber: string;
  productId: string;
  productName: string;
  version: string;
  status: string;
  isDefault: boolean;
};
type MaterialOption = { id: string; name: string; unit: string };
type MaterialRow = {
  productId: string;
  productName: string;
  unit: string;
  qtyPerUnit: number;
  normalPerUnit?: number;
  damagePerUnit?: number;
  onHand: number;
  reserved: number;
  incoming: number;
  extra: number;
  usable: number;
  possibleUnits: number;
  required: number;
  normalRequired?: number;
  expectedDamage?: number;
  shortage: number;
  leftover: number;
  isBottleneck: boolean;
};
type CapacityItem = {
  bomId: string;
  bomNumber: string;
  productId: string;
  productName: string;
  sku: string;
  uom: string;
  materialCapacity: number;
  timeCapacity: number | null;
  combinedCapacity: number;
  bottleneck: { productId: string; productName: string; unit: string } | null;
  componentCount: number;
};
type CapacityResult = CapacityItem & {
  bomQuantity: number;
  processLossPercentage: number;
  plannedQty: number | null;
  canMakePlan: boolean;
  materials: MaterialRow[];
  shortages: MaterialRow[];
  buyList: { productId: string; productName: string; unit: string; shortQty: number }[];
  time: {
    hasRouting: boolean;
    dailyUnits: number | null;
    horizonUnits: number | null;
    bottleneckWorkstation: string | null;
    operations: {
      operationName: string;
      workstation: string;
      runTimeMins: number;
      setupTimeMins: number;
      hoursPerDay: number;
      efficiency: number;
      dailyUnits: number;
    }[];
  };
};
type MixResult = {
  feasible: boolean;
  lines: Array<CapacityResult | { error: string; productId: string | null; bomId: string | null; quantity: number }>;
  materialTotals: {
    productId: string;
    productName: string;
    unit: string;
    required: number;
    normalRequired?: number;
    expectedDamage?: number;
    usable: number;
    shortage: number;
    leftover: number;
  }[];
};
type ExtraLine = { productId: string; qty: string };
type MixLine = { key: string; bomId: string; quantity: string };

type OptionsState = {
  locationId: string;
  stockMode: 'available' | 'current';
  includeIncoming: boolean;
  reserveOpenWorkOrders: boolean;
  safetyPercent: string;
  applyScrap: boolean;
  applyProcessLoss: boolean;
  explodeSubAssemblies: boolean;
  horizonDays: string;
};

const DEFAULT_OPTIONS: OptionsState = {
  locationId: '',
  stockMode: 'available',
  includeIncoming: false,
  reserveOpenWorkOrders: false,
  safetyPercent: '0',
  applyScrap: true,
  applyProcessLoss: true,
  explodeSubAssemblies: false,
  horizonDays: '1'
};

async function mfgCall<T>(method: 'get' | 'post', path: string, body?: unknown): Promise<T> {
  const res =
    method === 'get' ? await apiClient.get(`/api/manufacturing${path}`) : await apiClient.post(`/api/manufacturing${path}`, body || {});
  const payload = (res.data ?? {}) as { data?: T; message?: string };
  if (!res.success) {
    throw new Error(payload.message || res.message || 'Production capacity request failed');
  }
  return payload.data as T;
}

function qty(value: number | null | undefined) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
}

function wholeUnits(value: number | null | undefined) {
  return Math.floor(Number(value || 0) + 1e-9);
}

function optionsQuery(options: OptionsState, extraStock: ExtraLine[]) {
  const params = new URLSearchParams();
  if (options.locationId) params.set('locationId', options.locationId);
  params.set('stockMode', options.stockMode);
  params.set('includeIncoming', options.includeIncoming ? '1' : '0');
  params.set('reserveOpenWorkOrders', options.reserveOpenWorkOrders ? '1' : '0');
  params.set('safetyPercent', options.safetyPercent || '0');
  params.set('applyScrap', options.applyScrap ? '1' : '0');
  params.set('applyProcessLoss', options.applyProcessLoss ? '1' : '0');
  params.set('explodeSubAssemblies', options.explodeSubAssemblies ? '1' : '0');
  params.set('horizonDays', options.horizonDays || '1');
  const extras = extraStock
    .filter((row) => row.productId && Number(row.qty) > 0)
    .map((row) => ({ productId: row.productId, qty: Number(row.qty) }));
  if (extras.length) params.set('extraStock', JSON.stringify(extras));
  return params.toString();
}

function optionsBody(options: OptionsState, extraStock: ExtraLine[]) {
  return {
    locationId: options.locationId || undefined,
    stockMode: options.stockMode,
    includeIncoming: options.includeIncoming,
    reserveOpenWorkOrders: options.reserveOpenWorkOrders,
    safetyPercent: Number(options.safetyPercent || 0),
    applyScrap: options.applyScrap,
    applyProcessLoss: options.applyProcessLoss,
    explodeSubAssemblies: options.explodeSubAssemblies,
    horizonDays: Number(options.horizonDays || 1),
    extraStock: extraStock
      .filter((row) => row.productId && Number(row.qty) > 0)
      .map((row) => ({ productId: row.productId, qty: Number(row.qty) }))
  };
}

function CapacityCards({ result }: { result: CapacityResult }) {
  return (
    <div className="mb-4 grid gap-3 md:grid-cols-4">
      <div className="rounded-xl border border-[#DDE4EE] bg-[#F8FAFC] px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8FA6]">Material capacity</p>
        <p className="mt-1 text-[22px] font-extrabold text-[#014582]">{qty(result.materialCapacity)}</p>
        <p className="text-[11px] text-[#52677E]">
          {wholeUnits(result.materialCapacity)} whole {result.uom}
        </p>
      </div>
      <div className="rounded-xl border border-[#DDE4EE] bg-[#F8FAFC] px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8FA6]">Time capacity</p>
        <p className="mt-1 text-[22px] font-extrabold text-[#1A1A2E]">
          {result.timeCapacity == null ? '—' : qty(result.timeCapacity)}
        </p>
        <p className="text-[11px] text-[#52677E]">
          {result.time.hasRouting ? `Workstation ${result.time.bottleneckWorkstation || ''}` : 'No routing on this BOM'}
        </p>
      </div>
      <div className="rounded-xl border border-[#DDE4EE] bg-[#F8FAFC] px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8FA6]">Combined capacity</p>
        <p className="mt-1 text-[22px] font-extrabold text-[#1A1A2E]">{qty(result.combinedCapacity)}</p>
        <p className="text-[11px] text-[#52677E]">Minimum of material and time</p>
      </div>
      <div className="rounded-xl border border-[#DDE4EE] bg-[#F8FAFC] px-3 py-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8FA6]">Bottleneck</p>
        <p className="mt-1 text-[15px] font-extrabold text-[#1A1A2E]">{result.bottleneck?.productName || '—'}</p>
        <p className="text-[11px] text-[#52677E]">Limiting raw material</p>
      </div>
    </div>
  );
}

function MaterialsTable({ rows, planned }: { rows: MaterialRow[]; planned: boolean }) {
  const columns = planned
    ? ['Material', 'Normal / unit', 'Damage / unit', 'Total / unit', 'Normal req.', 'Expected damage', 'Total req.', 'Usable', 'Shortage', 'Leftover', 'Can make']
    : ['Material', 'Normal / unit', 'Damage / unit', 'Total / unit', 'On hand', 'Incoming', 'Extra', 'Usable', 'Can make'];
  return (
    <HRTable columns={columns}>
      {rows.map((row) => (
        <HRTableRow key={row.productId}>
          <HRTableCell>
            <span className={row.isBottleneck ? 'font-bold text-[#b45309]' : ''}>
              {row.productName}
              {row.isBottleneck ? ' · bottleneck' : ''}
            </span>
          </HRTableCell>
          <HRTableCell>
            {qty(row.normalPerUnit ?? row.qtyPerUnit)} {row.unit}
          </HRTableCell>
          <HRTableCell>
            {qty(row.damagePerUnit || 0)} {row.unit}
          </HRTableCell>
          <HRTableCell>
            {qty(row.qtyPerUnit)} {row.unit}
          </HRTableCell>
          {planned ? (
            <>
              <HRTableCell>
                {qty(row.normalRequired ?? row.required)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.expectedDamage || 0)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.required)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.usable)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                <span className={row.shortage > 0 ? 'font-bold text-[#e24c4c]' : ''}>
                  {qty(row.shortage)} {row.unit}
                </span>
              </HRTableCell>
              <HRTableCell>
                {qty(row.leftover)} {row.unit}
              </HRTableCell>
            </>
          ) : (
            <>
              <HRTableCell>
                {qty(row.onHand)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.incoming)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.extra)} {row.unit}
              </HRTableCell>
              <HRTableCell>
                {qty(row.usable)} {row.unit}
              </HRTableCell>
            </>
          )}
          <HRTableCell>{qty(row.possibleUnits)}</HRTableCell>
        </HRTableRow>
      ))}
    </HRTable>
  );
}

export default function ProductionCapacityPage({
  paneKey = ''
}: {
  workspaceSlug?: string;
  paneKey?: string;
} = {}) {
  const [scenario, setScenario] = useState<Scenario>('overview');
  const [options, setOptions] = useState<OptionsState>(DEFAULT_OPTIONS);
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [boms, setBoms] = useState<BomOption[]>([]);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [items, setItems] = useState<CapacityItem[]>([]);
  const [openWorkOrders, setOpenWorkOrders] = useState(0);
  const [selectedBomId, setSelectedBomId] = useState('');
  const [planQty, setPlanQty] = useState('1');
  const [result, setResult] = useState<CapacityResult | null>(null);
  const [mixLines, setMixLines] = useState<MixLine[]>([{ key: '1', bomId: '', quantity: '1' }]);
  const [mix, setMix] = useState<MixResult | null>(null);
  const [extraStock, setExtraStock] = useState<ExtraLine[]>([{ productId: '', qty: '' }]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState(false);
  const [error, setError] = useState('');

  useMfgPaneReady(paneKey, !loading);

  const selectedBom = useMemo(() => boms.find((bom) => bom.id === selectedBomId) || null, [boms, selectedBomId]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await mfgCall<{
        locations: LocationRow[];
        boms: BomOption[];
        materials: MaterialOption[];
        items: CapacityItem[];
        openWorkOrders: number;
      }>('get', `/production-capacity?${optionsQuery(options, extraStock)}`);
      setLocations(data.locations || []);
      setBoms(data.boms || []);
      setMaterials(data.materials || []);
      setItems(data.items || []);
      setOpenWorkOrders(data.openWorkOrders || 0);
      setSelectedBomId((current) => current || data.items?.[0]?.bomId || data.boms?.[0]?.id || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load production capacity');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [options, extraStock]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const calculateItem = useCallback(
    async (quantity?: number) => {
      if (!selectedBomId) {
        setError('Select a finished item BOM');
        return;
      }
      setCalculating(true);
      setError('');
      try {
        const data = await mfgCall<{ result: CapacityResult }>('post', '/production-capacity/calculate', {
          ...optionsBody(options, extraStock),
          bomId: selectedBomId,
          quantity: quantity && quantity > 0 ? quantity : undefined
        });
        setResult(data.result);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to calculate capacity');
        setResult(null);
      } finally {
        setCalculating(false);
      }
    },
    [extraStock, options, selectedBomId]
  );

  const calculateMix = useCallback(async () => {
    const lines = mixLines
      .filter((line) => line.bomId && Number(line.quantity) > 0)
      .map((line) => ({ bomId: line.bomId, quantity: Number(line.quantity) }));
    if (!lines.length) {
      setError('Add at least one item and quantity');
      return;
    }
    setCalculating(true);
    setError('');
    try {
      const data = await mfgCall<{ mix: MixResult }>('post', '/production-capacity/calculate', {
        ...optionsBody(options, extraStock),
        lines
      });
      setMix(data.mix);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to calculate mix capacity');
      setMix(null);
    } finally {
      setCalculating(false);
    }
  }, [extraStock, mixLines, options]);

  useEffect(() => {
    if (scenario === 'item' && selectedBomId) void calculateItem();
    if (scenario === 'plan' && selectedBomId) void calculateItem(Number(planQty) || 1);
    if (scenario === 'whatif' && selectedBomId) void calculateItem(Number(planQty) || undefined);
  }, [scenario, selectedBomId, planQty, calculateItem]);

  const fieldCls =
    'w-full rounded border border-[#c7c7c7] bg-white px-2.5 py-2 text-[12.5px] text-[#171717] outline-none focus:border-[#014582]';
  const checkCls = 'h-3.5 w-3.5 rounded border-[#c7c7c7]';

  return (
    <HRPage>
      <div className="mb-4 flex items-start justify-between gap-4 border-b border-[#e2e2e2] pb-3">
        <div>
          <p className="text-[11px] text-[#7c7c7c]">Manufacturing</p>
          <h1 className="flex items-center gap-2 text-[18px] font-semibold text-[#171717]">
            <Gauge className="h-4 w-4 text-[#525252]" />
            Production Capacity
          </h1>
          <p className="mt-0.5 text-[12px] text-[#7c7c7c]">
            See how many finished items current raw material can make, and what a production plan still needs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void loadOverview();
            if (scenario === 'item') void calculateItem();
            if (scenario === 'plan') void calculateItem(Number(planQty) || 1);
            if (scenario === 'mix') void calculateMix();
            if (scenario === 'whatif') void calculateItem(Number(planQty) || undefined);
          }}
          className="inline-flex items-center gap-2 rounded border border-[#c7c7c7] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#171717] hover:bg-[#f3f3f3]"
        >
          <RefreshCcw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      <HRCard title="Factory assumptions" className="mb-4">
        <div className="grid gap-3 md:grid-cols-4">
          <label className="block text-[12px]">
            <span className="mb-1 block text-[#525252]">Warehouse</span>
            <select
              className={fieldCls}
              value={options.locationId}
              onChange={(e) => setOptions((prev) => ({ ...prev, locationId: e.target.value }))}
            >
              <option value="">All warehouses</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                  {loc.code ? ` (${loc.code})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="mb-1 block text-[#525252]">Stock basis</span>
            <select
              className={fieldCls}
              value={options.stockMode}
              onChange={(e) =>
                setOptions((prev) => ({ ...prev, stockMode: e.target.value === 'current' ? 'current' : 'available' }))
              }
            >
              <option value="available">Available (after reservations)</option>
              <option value="current">On hand (current stock)</option>
            </select>
          </label>
          <label className="block text-[12px]">
            <span className="mb-1 block text-[#525252]">Safety stock keep %</span>
            <input
              className={fieldCls}
              type="number"
              min={0}
              max={90}
              value={options.safetyPercent}
              onChange={(e) => setOptions((prev) => ({ ...prev, safetyPercent: e.target.value }))}
            />
          </label>
          <label className="block text-[12px]">
            <span className="mb-1 block text-[#525252]">Workstation horizon (days)</span>
            <input
              className={fieldCls}
              type="number"
              min={1}
              max={365}
              value={options.horizonDays}
              onChange={(e) => setOptions((prev) => ({ ...prev, horizonDays: e.target.value }))}
            />
          </label>
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          <label className="flex items-center gap-2 text-[12.5px] text-[#171717]">
            <input
              type="checkbox"
              className={checkCls}
              checked={options.includeIncoming}
              onChange={(e) => setOptions((prev) => ({ ...prev, includeIncoming: e.target.checked }))}
            />
            Include incoming purchase orders
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-[#171717]">
            <input
              type="checkbox"
              className={checkCls}
              checked={options.reserveOpenWorkOrders}
              onChange={(e) => setOptions((prev) => ({ ...prev, reserveOpenWorkOrders: e.target.checked }))}
            />
            Reserve material for open work orders ({openWorkOrders})
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-[#171717]">
            <input
              type="checkbox"
              className={checkCls}
              checked={options.applyScrap}
              onChange={(e) => setOptions((prev) => ({ ...prev, applyScrap: e.target.checked }))}
            />
            Apply component expected damage
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-[#171717]">
            <input
              type="checkbox"
              className={checkCls}
              checked={options.applyProcessLoss}
              onChange={(e) => setOptions((prev) => ({ ...prev, applyProcessLoss: e.target.checked }))}
            />
            Apply BOM process loss %
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-[#171717]">
            <input
              type="checkbox"
              className={checkCls}
              checked={options.explodeSubAssemblies}
              onChange={(e) => setOptions((prev) => ({ ...prev, explodeSubAssemblies: e.target.checked }))}
            />
            Explode sub-assemblies to raw material
          </label>
        </div>
      </HRCard>

      <div className="mb-4 inline-flex flex-wrap rounded border border-[#c7c7c7] bg-white p-0.5 text-[12px]">
        {(
          [
            ['overview', 'What can we make'],
            ['item', 'One item capacity'],
            ['plan', 'Plan a quantity'],
            ['mix', 'Mix of items'],
            ['whatif', 'What-if / extra stock']
          ] as Array<[Scenario, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setScenario(key)}
            className={`rounded px-2.5 py-1 ${scenario === key ? 'bg-[#171717] text-white' : 'text-[#525252]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="mb-3 text-sm text-[#e24c4c]">{error}</p>}

      {scenario === 'overview' && (
        <HRCard title="Finished items from current stock">
          {loading ? (
            <p className="text-sm text-[#7A8FA6]">Calculating capacity…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-[#7A8FA6]">No active BOMs found. Create a BOM first, then return here.</p>
          ) : (
            <HRTable columns={['Item', 'BOM', 'Material capacity', 'Time capacity', 'Combined', 'Bottleneck', '']}>
              {items.map((item) => (
                <HRTableRow key={item.bomId}>
                  <HRTableCell>
                    {item.productName}
                    {item.sku ? ` · ${item.sku}` : ''}
                  </HRTableCell>
                  <HRTableCell>{item.bomNumber}</HRTableCell>
                  <HRTableCell>
                    {qty(item.materialCapacity)} {item.uom}
                    <span className="ml-1 text-[11px] text-[#7c7c7c]">({wholeUnits(item.materialCapacity)} whole)</span>
                  </HRTableCell>
                  <HRTableCell>{item.timeCapacity == null ? '—' : qty(item.timeCapacity)}</HRTableCell>
                  <HRTableCell>{qty(item.combinedCapacity)}</HRTableCell>
                  <HRTableCell>{item.bottleneck?.productName || '—'}</HRTableCell>
                  <HRTableCell>
                    <button
                      type="button"
                      className="text-[12px] font-semibold text-[#014582] hover:underline"
                      onClick={() => {
                        setSelectedBomId(item.bomId);
                        setScenario('item');
                      }}
                    >
                      Open
                    </button>
                  </HRTableCell>
                </HRTableRow>
              ))}
            </HRTable>
          )}
        </HRCard>
      )}

      {(scenario === 'item' || scenario === 'plan' || scenario === 'whatif') && (
        <>
          <HRCard title={scenario === 'plan' ? 'Plan a production quantity' : scenario === 'whatif' ? 'What-if extra stock' : 'One item capacity'} className="mb-4">
            <div className="grid gap-3 md:grid-cols-3">
              <label className="block text-[12px] md:col-span-2">
                <span className="mb-1 block text-[#525252]">Finished item / BOM</span>
                <select className={fieldCls} value={selectedBomId} onChange={(e) => setSelectedBomId(e.target.value)}>
                  <option value="">Select…</option>
                  {boms.map((bom) => (
                    <option key={bom.id} value={bom.id}>
                      {bom.productName} · {bom.bomNumber} ({bom.status})
                    </option>
                  ))}
                </select>
              </label>
              {(scenario === 'plan' || scenario === 'whatif') && (
                <label className="block text-[12px]">
                  <span className="mb-1 block text-[#525252]">Quantity to manufacture</span>
                  <input
                    className={fieldCls}
                    type="number"
                    min={0}
                    step="0.0001"
                    value={planQty}
                    onChange={(e) => setPlanQty(e.target.value)}
                  />
                </label>
              )}
            </div>
            {selectedBom && (
              <p className="mt-2 text-[12px] text-[#7c7c7c]">
                Capacity uses this BOM with scrap and process loss when those assumptions are on.
              </p>
            )}
          </HRCard>

          {scenario === 'whatif' && (
            <HRCard title="What-if purchased or transferred material" className="mb-4">
              <p className="mb-3 text-[12px] text-[#7c7c7c]">
                Add extra raw material to see the new capacity and remaining shortage before the stock actually arrives.
              </p>
              {extraStock.map((line, index) => (
                <div key={`extra-${index}`} className="mb-2 grid gap-2 md:grid-cols-[1fr_140px_40px]">
                  <select
                    className={fieldCls}
                    value={line.productId}
                    onChange={(e) =>
                      setExtraStock((prev) => prev.map((row, i) => (i === index ? { ...row, productId: e.target.value } : row)))
                    }
                  >
                    <option value="">Raw material…</option>
                    {materials.map((mat) => (
                      <option key={mat.id} value={mat.id}>
                        {mat.name} ({mat.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    className={fieldCls}
                    type="number"
                    min={0}
                    step="0.0001"
                    placeholder="Qty"
                    value={line.qty}
                    onChange={(e) =>
                      setExtraStock((prev) => prev.map((row, i) => (i === index ? { ...row, qty: e.target.value } : row)))
                    }
                  />
                  <button
                    type="button"
                    className="rounded border border-[#c7c7c7] text-[#525252]"
                    onClick={() => setExtraStock((prev) => prev.filter((_, i) => i !== index))}
                  >
                    <Trash2 className="mx-auto h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[#014582]"
                onClick={() => setExtraStock((prev) => [...prev, { productId: '', qty: '' }])}
              >
                <Plus className="h-3.5 w-3.5" />
                Add material
              </button>
            </HRCard>
          )}

          <HRCard title={result ? `${result.productName} · ${result.bomNumber}` : 'Capacity result'}>
            {calculating ? (
              <p className="text-sm text-[#7A8FA6]">Calculating…</p>
            ) : !result ? (
              <p className="text-sm text-[#7A8FA6]">Select a BOM to calculate capacity.</p>
            ) : (
              <>
                <CapacityCards result={result} />
                {result.plannedQty != null && (
                  <div
                    className={`mb-3 rounded-xl px-3 py-2 text-[12.5px] ${
                      result.canMakePlan ? 'bg-[#ecfdf3] text-[#166534]' : 'bg-[#fff5f5] text-[#b91c1c]'
                    }`}
                  >
                    {result.canMakePlan
                      ? `Stock can cover ${qty(result.plannedQty)} ${result.uom} of ${result.productName}.`
                      : `Stock cannot cover ${qty(result.plannedQty)} ${result.uom}. Buy or wait for the shortage below.`}
                  </div>
                )}
                <MaterialsTable rows={result.materials} planned={result.plannedQty != null} />
                {result.buyList.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-[12px] font-bold text-[#1A1A2E]">Buy list</p>
                    <HRTable columns={['Material', 'Short qty']}>
                      {result.buyList.map((row) => (
                        <HRTableRow key={row.productId}>
                          <HRTableCell>{row.productName}</HRTableCell>
                          <HRTableCell>
                            {qty(row.shortQty)} {row.unit}
                          </HRTableCell>
                        </HRTableRow>
                      ))}
                    </HRTable>
                  </div>
                )}
                {result.time.hasRouting && (
                  <div className="mt-4">
                    <p className="mb-2 text-[12px] font-bold text-[#1A1A2E]">Workstation time</p>
                    <HRTable columns={['Operation', 'Workstation', 'Run min', 'Setup min', 'Hours/day', 'Daily units']}>
                      {result.time.operations.map((op) => (
                        <HRTableRow key={`${op.operationName}-${op.workstation}`}>
                          <HRTableCell>{op.operationName}</HRTableCell>
                          <HRTableCell>{op.workstation}</HRTableCell>
                          <HRTableCell>{qty(op.runTimeMins)}</HRTableCell>
                          <HRTableCell>{qty(op.setupTimeMins)}</HRTableCell>
                          <HRTableCell>{qty(op.hoursPerDay)}</HRTableCell>
                          <HRTableCell>{qty(op.dailyUnits)}</HRTableCell>
                        </HRTableRow>
                      ))}
                    </HRTable>
                  </div>
                )}
              </>
            )}
          </HRCard>
        </>
      )}

      {scenario === 'mix' && (
        <>
          <HRCard title="Shared-stock production mix" className="mb-4">
            <p className="mb-3 text-[12px] text-[#7c7c7c]">
              Add finished items in the order you will run them. Shared raw material is allocated down the list, so later
              items see leftover stock.
            </p>
            {mixLines.map((line, index) => (
              <div key={line.key} className="mb-2 grid gap-2 md:grid-cols-[1fr_140px_40px]">
                <select
                  className={fieldCls}
                  value={line.bomId}
                  onChange={(e) =>
                    setMixLines((prev) => prev.map((row) => (row.key === line.key ? { ...row, bomId: e.target.value } : row)))
                  }
                >
                  <option value="">Finished item / BOM…</option>
                  {boms.map((bom) => (
                    <option key={bom.id} value={bom.id}>
                      {bom.productName} · {bom.bomNumber}
                    </option>
                  ))}
                </select>
                <input
                  className={fieldCls}
                  type="number"
                  min={0}
                  step="0.0001"
                  value={line.quantity}
                  onChange={(e) =>
                    setMixLines((prev) =>
                      prev.map((row) => (row.key === line.key ? { ...row, quantity: e.target.value } : row))
                    )
                  }
                />
                <button
                  type="button"
                  className="rounded border border-[#c7c7c7] text-[#525252]"
                  onClick={() => setMixLines((prev) => prev.filter((row) => row.key !== line.key))}
                  disabled={mixLines.length === 1}
                >
                  <Trash2 className="mx-auto h-3.5 w-3.5" />
                </button>
                {index === mixLines.length - 1 ? null : null}
              </div>
            ))}
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                type="button"
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#014582]"
                onClick={() =>
                  setMixLines((prev) => [...prev, { key: String(Date.now()), bomId: selectedBomId, quantity: '1' }])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Add item
              </button>
              <button
                type="button"
                onClick={() => void calculateMix()}
                disabled={calculating}
                className="rounded bg-[#014582] px-3 py-1.5 text-[12.5px] font-semibold text-white disabled:opacity-50"
              >
                {calculating ? 'Checking mix…' : 'Check mix'}
              </button>
            </div>
          </HRCard>

          {mix && (
            <HRCard title={mix.feasible ? 'Mix is feasible' : 'Mix needs more material'}>
              <p className={`mb-3 text-[12.5px] ${mix.feasible ? 'text-[#166534]' : 'text-[#b91c1c]'}`}>
                {mix.feasible
                  ? 'Current stock can cover this production mix.'
                  : 'This mix exceeds available raw material. Shortage is listed below.'}
              </p>
              <HRTable columns={['Item', 'Plan qty', 'Can still make', 'Bottleneck', 'Plan covered']}>
                {mix.lines.map((line, index) =>
                  'error' in line ? (
                    <HRTableRow key={`mix-err-${index}`}>
                      <HRTableCell>{line.error}</HRTableCell>
                      <HRTableCell>{qty(line.quantity)}</HRTableCell>
                      <HRTableCell>—</HRTableCell>
                      <HRTableCell>—</HRTableCell>
                      <HRTableCell>No</HRTableCell>
                    </HRTableRow>
                  ) : (
                    <HRTableRow key={`${line.bomId}-${index}`}>
                      <HRTableCell>
                        {line.productName} · {line.bomNumber}
                      </HRTableCell>
                      <HRTableCell>
                        {qty(line.plannedQty)} {line.uom}
                      </HRTableCell>
                      <HRTableCell>{qty(line.materialCapacity)}</HRTableCell>
                      <HRTableCell>{line.bottleneck?.productName || '—'}</HRTableCell>
                      <HRTableCell>{line.canMakePlan ? 'Yes' : 'No'}</HRTableCell>
                    </HRTableRow>
                  )
                )}
              </HRTable>
              <div className="mt-4">
                <p className="mb-2 text-[12px] font-bold text-[#1A1A2E]">Shared material totals</p>
                <HRTable columns={['Material', 'Usable at start', 'Normal req.', 'Expected damage', 'Total req.', 'Shortage', 'Leftover']}>
                  {mix.materialTotals.map((row) => (
                    <HRTableRow key={row.productId}>
                      <HRTableCell>{row.productName}</HRTableCell>
                      <HRTableCell>
                        {qty(row.usable)} {row.unit}
                      </HRTableCell>
                      <HRTableCell>
                        {qty(row.normalRequired ?? row.required)} {row.unit}
                      </HRTableCell>
                      <HRTableCell>
                        {qty(row.expectedDamage || 0)} {row.unit}
                      </HRTableCell>
                      <HRTableCell>
                        {qty(row.required)} {row.unit}
                      </HRTableCell>
                      <HRTableCell>
                        <span className={row.shortage > 0 ? 'font-bold text-[#e24c4c]' : ''}>
                          {qty(row.shortage)} {row.unit}
                        </span>
                      </HRTableCell>
                      <HRTableCell>
                        {qty(row.leftover)} {row.unit}
                      </HRTableCell>
                    </HRTableRow>
                  ))}
                </HRTable>
              </div>
            </HRCard>
          )}
        </>
      )}
    </HRPage>
  );
}

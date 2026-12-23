'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { HRActionButton, HRCard, HRTable, HRTableCell, HRTableRow } from '@/hr/ui';
import { apiClient } from '@/lib/api-client';
import type { MfgRow } from '@/lib/mfg-workspace-service';

type CostLine = {
  category: string;
  planned: number;
  actual: number;
  variance: number;
  quantity: number;
  rate: number;
  formula: string;
  rateSource?: string;
  sourceDocument?: string;
  sourcePath?: string;
};

type ProductionCost = {
  id: string;
  category: string;
  description: string;
  amount: number;
  status: string;
  treatment: string;
  allocationBasis: string;
  referenceNumber: string;
  sourceType: string;
};

type CostingPayload = {
  plannedCost: number;
  actualCost: number;
  variance: number;
  unitCost: number;
  goodQuantity: number;
  incomplete?: boolean;
  warnings?: string[];
  allocationRule?: string;
  breakdown?: CostLine[];
  productionCosts?: ProductionCost[];
};

const CATEGORIES = [
  ['electricity', 'Electricity'],
  ['factory_rent', 'Factory rent allocation'],
  ['supervisor_wages', 'Supervisor wages'],
  ['consumables', 'Consumables'],
  ['repair_maintenance', 'Repair / maintenance'],
  ['subcontracting', 'Subcontracting'],
  ['quality_testing', 'Quality / testing'],
  ['freight_production', 'Freight within production'],
  ['custom', 'Custom production cost']
] as const;

function money(value: number | null | undefined) {
  const n = Number(value || 0);
  return n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

async function mfgGet<T>(path: string): Promise<T> {
  const res = await apiClient.get(`/api/manufacturing${path}`);
  const payload = (res.data ?? {}) as { data?: T; message?: string };
  if (!res.success) throw new Error(payload.message || res.message || 'Request failed');
  return payload.data as T;
}

async function mfgPost<T>(path: string, body: unknown): Promise<T> {
  const res = await apiClient.post(`/api/manufacturing${path}`, body);
  const payload = (res.data ?? {}) as { data?: T; message?: string };
  if (!res.success) throw new Error(payload.message || res.message || 'Request failed');
  return payload.data as T;
}

export function MfgWorkOrderCosting({
  row,
  onSaved
}: {
  row: MfgRow;
  onSaved?: () => void;
}) {
  const orderId = String(row.id || '');
  const status = String(row.status || '');
  const remaining = Math.max(0, Number(row.plannedQuantity || 0) - Number(row.producedQuantity || 0));
  const [data, setData] = useState<CostingPayload | null>((row.costing as CostingPayload) || null);
  const [previewQty, setPreviewQty] = useState(String(remaining || row.plannedQuantity || ''));
  const [preview, setPreview] = useState<{ unitCost: number; receiptCost: number; rule: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category: 'consumables',
    description: '',
    amount: '',
    postingDate: new Date().toISOString().slice(0, 10),
    vendorName: '',
    referenceNumber: '',
    treatment: 'direct',
    allocationBasis: 'quantity',
    linkedExpenseId: '',
    linkedPurchaseInvoiceId: ''
  });

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const costing = await mfgGet<CostingPayload>(`/production-orders/${orderId}/costing`);
      setData(costing);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load costing');
    }
  }, [orderId]);

  useEffect(() => {
    void load();
  }, [load, row.status, row.producedQuantity]);

  const addCost = async () => {
    setSaving(true);
    try {
      await mfgPost(`/production-orders/${orderId}/production-costs`, {
        ...form,
        amount: Number(form.amount || 0)
      });
      toast.success('Production cost saved as draft');
      await load();
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add production cost');
    } finally {
      setSaving(false);
    }
  };

  const postCost = async (costId: string) => {
    setSaving(true);
    try {
      await mfgPost(`/production-orders/${orderId}/production-costs/${costId}/post`, {});
      toast.success('Production cost posted to WIP');
      await load();
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not post production cost');
    } finally {
      setSaving(false);
    }
  };

  const reverseCost = async (costId: string) => {
    setSaving(true);
    try {
      await mfgPost(`/production-orders/${orderId}/production-costs/${costId}/reverse`, { reason: 'Reversed from Work Order costing' });
      toast.success('Production cost reversed');
      await load();
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reverse production cost');
    } finally {
      setSaving(false);
    }
  };

  const loadPreview = async () => {
    try {
      const result = await mfgGet<{ unitCost: number; receiptCost: number; rule: string }>(
        `/production-orders/${orderId}/costing/receipt-preview?quantity=${encodeURIComponent(previewQty || '0')}`
      );
      setPreview(result);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not preview receipt cost');
    }
  };

  const locked = ['Cancelled', 'Closed'].includes(status);

  return (
    <HRCard>
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#171717]">Costing</h2>
          <p className="text-xs text-[#7A8FA6]">
            Planned cost comes from the BOM estimate. Actual cost uses consumed material valuation, Job Card time and posted production costs.
          </p>
        </div>
        <Link href={`/manufacturing/manufacturing/report/cost-breakdown?workOrder=${encodeURIComponent(String(row.orderNumber || ''))}`} className="text-sm font-semibold text-[#014582] underline">
          Cost Breakdown report
        </Link>
      </div>

      {data?.incomplete ? (
        <p className="mb-3 rounded-xl bg-[#FFF6E8] px-3 py-2 text-sm text-[#8A5A00]">
          Costing is incomplete: {(data.warnings || []).join(' ')}
        </p>
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <div><p className="text-xs text-[#7A8FA6]">Planned</p><p className="font-semibold">{money(data?.plannedCost)}</p></div>
        <div><p className="text-xs text-[#7A8FA6]">Actual</p><p className="font-semibold">{money(data?.actualCost)}</p></div>
        <div><p className="text-xs text-[#7A8FA6]">Variance</p><p className="font-semibold">{money(data?.variance)}</p></div>
        <div><p className="text-xs text-[#7A8FA6]">Actual cost / good unit</p><p className="font-semibold">{money(data?.unitCost)}</p></div>
      </div>

      <div className="overflow-x-auto">
        <HRTable columns={['Category', 'Planned', 'Actual', 'Variance', 'Qty/Hours', 'Rate', 'Formula', 'Source']}>
          {(data?.breakdown || []).map((line) => (
            <HRTableRow key={line.category}>
              <HRTableCell>{line.category}</HRTableCell>
              <HRTableCell>{money(line.planned)}</HRTableCell>
              <HRTableCell>{money(line.actual)}</HRTableCell>
              <HRTableCell>{money(line.variance)}</HRTableCell>
              <HRTableCell>{line.quantity || '—'}</HRTableCell>
              <HRTableCell>{money(line.rate)}</HRTableCell>
              <HRTableCell>{line.formula || '—'}</HRTableCell>
              <HRTableCell>
                {line.sourcePath ? (
                  <Link href={line.sourcePath} className="font-semibold text-[#014582] underline">
                    {line.sourceDocument || 'Open'}
                  </Link>
                ) : (
                  line.sourceDocument || line.rateSource || '—'
                )}
              </HRTableCell>
            </HRTableRow>
          ))}
        </HRTable>
      </div>

      <p className="mt-3 text-xs text-[#7A8FA6]">{data?.allocationRule}</p>

      <div className="mt-5 rounded-xl border border-[#E6EDF5] p-3">
        <h3 className="mb-2 text-sm font-semibold">Finished goods receipt preview</h3>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-[#7A8FA6]">
            Receive qty
            <input
              className="mt-1 block w-32 rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm"
              value={previewQty}
              onChange={(event) => setPreviewQty(event.target.value)}
            />
          </label>
          <HRActionButton onClick={() => void loadPreview()}>Preview unit cost</HRActionButton>
        </div>
        {preview ? (
          <p className="mt-2 text-sm">
            Receipt cost {money(preview.receiptCost)} · unit cost {money(preview.unitCost)}. {preview.rule}
          </p>
        ) : null}
      </div>

      {!locked ? (
        <div className="mt-5 rounded-xl border border-[#E6EDF5] p-3">
          <h3 className="mb-2 text-sm font-semibold">Add Production Cost</h3>
          <div className="grid gap-2 sm:grid-cols-3">
            <select className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" type="date" value={form.postingDate} onChange={(e) => setForm({ ...form, postingDate: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Vendor (optional)" value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Reference / invoice" value={form.referenceNumber} onChange={(e) => setForm({ ...form, referenceNumber: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Link expense id" value={form.linkedExpenseId} onChange={(e) => setForm({ ...form, linkedExpenseId: e.target.value })} />
            <input className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" placeholder="Link purchase invoice id" value={form.linkedPurchaseInvoiceId} onChange={(e) => setForm({ ...form, linkedPurchaseInvoiceId: e.target.value })} />
            <select className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" value={form.treatment} onChange={(e) => setForm({ ...form, treatment: e.target.value })}>
              <option value="direct">Direct to this Work Order</option>
              <option value="allocated">Allocated across Work Orders</option>
            </select>
            <select className="rounded-xl border border-[#DDE4EE] px-3 py-2 text-sm" value={form.allocationBasis} onChange={(e) => setForm({ ...form, allocationBasis: e.target.value })}>
              <option value="quantity">Quantity</option>
              <option value="labour_hours">Labour hours</option>
              <option value="machine_hours">Machine hours</option>
              <option value="manual">Manual percentage</option>
            </select>
          </div>
          <p className="mt-2 text-xs text-[#7A8FA6]">
            Linked expense or purchase invoice pulls the posted amount. The same document cannot be linked twice. Admin, marketing and selling expenses are rejected.
          </p>
          <div className="mt-3">
            <HRActionButton disabled={saving} onClick={() => void addCost()}>Save draft cost</HRActionButton>
          </div>
        </div>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        <HRTable columns={['Category', 'Amount', 'Status', 'Source', 'Reference', '']}>
          {(data?.productionCosts || []).map((cost) => (
            <HRTableRow key={cost.id}>
              <HRTableCell>{cost.category}</HRTableCell>
              <HRTableCell>{money(cost.amount)}</HRTableCell>
              <HRTableCell>{cost.status}</HRTableCell>
              <HRTableCell>{cost.sourceType}</HRTableCell>
              <HRTableCell>{cost.referenceNumber || cost.description || '—'}</HRTableCell>
              <HRTableCell>
                {cost.status === 'Draft' ? <button type="button" className="text-sm font-semibold text-[#014582]" onClick={() => void postCost(cost.id)}>Post</button> : null}
                {cost.status === 'Posted' ? <button type="button" className="text-sm font-semibold text-[#014582]" onClick={() => void reverseCost(cost.id)}>Reverse</button> : null}
              </HRTableCell>
            </HRTableRow>
          ))}
        </HRTable>
      </div>
    </HRCard>
  );
}

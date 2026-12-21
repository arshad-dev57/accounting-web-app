'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { HRActionButton, HRCard, HRTable, HRTableCell, HRTableRow } from '@/hr/ui';
import { apiClient } from '@/lib/api-client';
import type { MfgRow } from '@/lib/mfg-workspace-service';

type MaterialLine = {
  reservationId: string | null;
  productId: string;
  productName: string;
  unit: string;
  plannedNormal: number;
  expectedDamage: number;
  totalRequirement: number;
  issuedQty: number;
  actualNormal: number;
  actualDamage: number;
  damageVariance: number | null;
  usageRecorded: boolean;
};

function qty(value: number | null | undefined) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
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

export function MfgWorkOrderMaterials({
  row,
  onSaved
}: {
  row: MfgRow;
  onSaved?: () => void;
}) {
  const orderId = String(row.id || '');
  const status = String(row.status || '');
  const canRecord = !['Draft', 'Planned', 'Cancelled', 'Closed'].includes(status);
  const seeded = useMemo(
    () => (Array.isArray(row.materialRequirements) ? (row.materialRequirements as MaterialLine[]) : []),
    [row.materialRequirements]
  );
  const [lines, setLines] = useState<MaterialLine[]>(seeded);
  const [draft, setDraft] = useState<Record<string, { actualNormal: string; actualDamage: string }>>({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const report = await mfgGet<{ materials: MaterialLine[] }>(`/production-orders/${orderId}/completion-report`);
      const materials = report.materials || [];
      setLines(materials);
      const next: Record<string, { actualNormal: string; actualDamage: string }> = {};
      for (const line of materials) {
        next[line.productId] = {
          actualNormal: line.usageRecorded ? String(line.actualNormal ?? '') : '',
          actualDamage: line.usageRecorded ? String(line.actualDamage ?? '') : ''
        };
      }
      setDraft(next);
    } catch (err) {
      if (seeded.length) setLines(seeded);
      else toast.error(err instanceof Error ? err.message : 'Could not load material breakdown');
    }
  }, [orderId, seeded]);

  useEffect(() => {
    void load();
  }, [load, row.status, row.producedQuantity]);

  const saveUsage = async () => {
    setSaving(true);
    try {
      const payload = lines.map((line) => {
        const values = draft[line.productId] || { actualNormal: '', actualDamage: '' };
        const actualConsumedQuantity = Number(values.actualNormal);
        const actualDamagedQuantity = Number(values.actualDamage);
        if (!Number.isFinite(actualConsumedQuantity) || actualConsumedQuantity < 0) {
          throw new Error(`${line.productName}: actual consumed quantity cannot be negative`);
        }
        if (!Number.isFinite(actualDamagedQuantity) || actualDamagedQuantity < 0) {
          throw new Error(`${line.productName}: actual damaged quantity cannot be negative`);
        }
        return {
          reservationId: line.reservationId,
          componentId: line.productId,
          actualConsumedQuantity,
          actualDamagedQuantity
        };
      });
      await mfgPost(`/production-orders/${orderId}/record-material-usage`, { lines: payload });
      toast.success('Actual consumed and actual damage recorded');
      await load();
      onSaved?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not record material usage');
    } finally {
      setSaving(false);
    }
  };

  if (!lines.length) return null;

  return (
    <div className="mt-4 space-y-4">
      <HRCard title="Material requirement">
        <p className="mb-3 text-xs text-[#52677E]">
          Planned normal use and expected damage come from the BOM snapshot on release. Expected damage is not actual damage.
        </p>
        <HRTable columns={['Component', 'UOM', 'Planned normal', 'Expected damage', 'Total requirement', 'Issued']}>
          {lines.map((line) => (
            <HRTableRow key={line.productId}>
              <HRTableCell>{line.productName}</HRTableCell>
              <HRTableCell>{line.unit}</HRTableCell>
              <HRTableCell>{qty(line.plannedNormal)}</HRTableCell>
              <HRTableCell>{qty(line.expectedDamage)}</HRTableCell>
              <HRTableCell>{qty(line.totalRequirement)}</HRTableCell>
              <HRTableCell>{qty(line.issuedQty)}</HRTableCell>
            </HRTableRow>
          ))}
        </HRTable>
      </HRCard>

      <HRCard title="Actual consumption and damage">
        <p className="mb-3 text-xs text-[#52677E]">
          Record actual consumed quantity and actual damaged / scrapped quantity separately. Stock ledger already reflects issued quantities.
        </p>
        <HRTable columns={['Component', 'Issued', 'Actual normal', 'Actual damage', 'Damage variance']}>
          {lines.map((line) => (
            <HRTableRow key={`usage-${line.productId}`}>
              <HRTableCell>{line.productName}</HRTableCell>
              <HRTableCell>
                {qty(line.issuedQty)} {line.unit}
              </HRTableCell>
              <HRTableCell>
                {canRecord ? (
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="w-28 rounded-lg border border-[#DDE4EE] px-2 py-1 text-sm"
                    value={draft[line.productId]?.actualNormal ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [line.productId]: {
                          actualNormal: e.target.value,
                          actualDamage: prev[line.productId]?.actualDamage ?? ''
                        }
                      }))
                    }
                  />
                ) : (
                  qty(line.actualNormal)
                )}
              </HRTableCell>
              <HRTableCell>
                {canRecord ? (
                  <input
                    type="number"
                    min={0}
                    step="any"
                    className="w-28 rounded-lg border border-[#DDE4EE] px-2 py-1 text-sm"
                    value={draft[line.productId]?.actualDamage ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        [line.productId]: {
                          actualNormal: prev[line.productId]?.actualNormal ?? '',
                          actualDamage: e.target.value
                        }
                      }))
                    }
                  />
                ) : (
                  qty(line.actualDamage)
                )}
              </HRTableCell>
              <HRTableCell>
                {line.damageVariance == null ? '—' : `${qty(line.damageVariance)} ${line.unit}`}
              </HRTableCell>
            </HRTableRow>
          ))}
        </HRTable>
        {canRecord ? (
          <div className="mt-3">
            <HRActionButton onClick={() => void saveUsage()} className={saving ? 'opacity-60 pointer-events-none' : ''}>
              Record actual usage
            </HRActionButton>
          </div>
        ) : null}
      </HRCard>

      <HRCard title="Completion report">
        <HRTable
          columns={[
            'Component',
            'Planned normal',
            'Expected damage',
            'Actual normal',
            'Actual damage',
            'Variance'
          ]}
        >
          {lines.map((line) => (
            <HRTableRow key={`report-${line.productId}`}>
              <HRTableCell>
                {line.productName} ({line.unit})
              </HRTableCell>
              <HRTableCell>{qty(line.plannedNormal)}</HRTableCell>
              <HRTableCell>{qty(line.expectedDamage)}</HRTableCell>
              <HRTableCell>{line.usageRecorded ? qty(line.actualNormal) : '—'}</HRTableCell>
              <HRTableCell>{line.usageRecorded ? qty(line.actualDamage) : '—'}</HRTableCell>
              <HRTableCell>
                {line.damageVariance == null ? '—' : qty(line.damageVariance)}
              </HRTableCell>
            </HRTableRow>
          ))}
        </HRTable>
      </HRCard>
    </div>
  );
}

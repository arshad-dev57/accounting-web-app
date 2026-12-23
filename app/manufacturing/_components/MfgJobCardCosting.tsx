'use client';

import React from 'react';
import { HRCard } from '@/hr/ui';
import type { MfgRow } from '@/lib/mfg-workspace-service';

type OperationCosting = {
  hours?: number;
  labourRate?: number;
  labourRateSource?: string;
  labourCost?: number;
  machineRate?: number;
  machineRateSource?: string;
  machineCost?: number;
  formulaLabour?: string;
  formulaMachine?: string;
  setupMins?: number;
  runMins?: number;
  idleMins?: number;
  overtimeMins?: number;
  warnings?: string[];
};

function money(value: number | null | undefined) {
  return Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function MfgJobCardCosting({ row }: { row: MfgRow }) {
  const costing = (row.operationCosting || {}) as OperationCosting;
  return (
    <HRCard>
      <h2 className="mb-2 text-[15px] font-semibold text-[#171717]">Actual operation cost</h2>
      <p className="mb-3 text-xs text-[#7A8FA6]">
        Cost uses completed time logs. Overlapping intervals are counted once. Enter worker time on the Time Logs tab.
      </p>
      {(costing.warnings || []).length ? (
        <p className="mb-3 rounded-xl bg-[#FFF6E8] px-3 py-2 text-sm text-[#8A5A00]">{(costing.warnings || []).join(' ')}</p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <div><p className="text-xs text-[#7A8FA6]">Hours</p><p className="font-semibold">{costing.hours ?? 0}</p></div>
        <div><p className="text-xs text-[#7A8FA6]">Labour</p><p className="font-semibold">{money(costing.labourCost)}</p><p className="text-xs text-[#7A8FA6]">{costing.formulaLabour} · {costing.labourRateSource}</p></div>
        <div><p className="text-xs text-[#7A8FA6]">Machine</p><p className="font-semibold">{money(costing.machineCost)}</p><p className="text-xs text-[#7A8FA6]">{costing.formulaMachine} · {costing.machineRateSource}</p></div>
      </div>
      <p className="mt-3 text-xs text-[#7A8FA6]">
        Setup {costing.setupMins || 0} min · Run {costing.runMins || 0} min · Idle {costing.idleMins || 0} min · Overtime {costing.overtimeMins || 0} min
      </p>
    </HRCard>
  );
}

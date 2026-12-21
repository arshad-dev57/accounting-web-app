'use client';

// Manufacturing list view: columns, search, and status filter come from the
// backend descriptor, so registry documents get a working screen automatically.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useSearchParams } from 'next/navigation';
import { useMfgPaneReady } from '@/lib/mfg-pane';
import { Layers, Plus, Printer } from 'lucide-react';
import toast from 'react-hot-toast';
import { HRActionButton, HRCard, HRPage, HRStatusBadge, HRTable, HRTableCell, HRTableRow, HRToolbar } from '@/hr/ui';
import { bomPrintSpec } from '@/lib/pdf-manufacturing-document';
import { PDFService } from '@/lib/pdf-service';
import { HrFilterBar } from '@/hr/components/hr-filter-bar';
import {
  mfgWorkspaceService,
  type MfgDescriptor,
  type MfgLinkOption,
  type MfgRow
} from '@/lib/mfg-workspace-service';
import { useMfgNav } from '@/lib/mfg-nav-context';

const PAGE_SIZE = 25;

function displayValue(row: MfgRow, column: string, descriptor: MfgDescriptor, options: Record<string, MfgLinkOption[]>): string {
  const field = descriptor.fields.find((f) => f.n === column);
  const raw = row[column];
  if (raw === null || raw === undefined || raw === '') return '—';

  if (field) {
    if (field.t === 'bool') return raw ? 'Yes' : 'No';
    if (String(field.t).startsWith('link') || ['employee', 'userLink', 'department', 'designation', 'office', 'costCenter', 'account', 'currencyCode', 'company', 'holiday'].includes(String(field.t))) {
      const label = row[`${column}Label`];
      if (typeof label === 'string' && label) return label;
      const list = options[String(field.o || field.t)] || [];
      const match = list.find((o) => o.id === String(raw));
      if (match) return match.label;
    }
    if (field.t === 'select' || field.t === 'data' || field.t === 'longText') return String(raw);
    if (['currency', 'float', 'int'].includes(String(field.t))) {
      const num = Number(raw);
      return Number.isFinite(num) ? num.toLocaleString(undefined, { maximumFractionDigits: 2 }) : String(raw);
    }
    if (field.t === 'date') return String(raw).slice(0, 10);
    if (field.t === 'datetime') {
      const d = new Date(String(raw));
      if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16).replace('T', ' ');
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    if (field.t === 'multiSelect' || field.t === 'multiEmployee') return Array.isArray(raw) ? `${raw.length} selected` : String(raw);
    if (field.t === 'table') return `${Array.isArray(raw) ? raw.length : 0} rows`;
    if (field.t === 'keyValue') return Object.keys((raw as object) || {}).length ? String(Object.keys((raw as object) || {}).length) : '—';
  }
  if (column === 'status') return String(raw);
  return typeof raw === 'object' ? JSON.stringify(raw) : String(raw);
}

export default function MfgDocumentListPage({
  workspaceSlug: workspaceProp,
  resource: resourceProp,
  paneKey = '',
}: {
  workspaceSlug?: string;
  resource?: string;
  paneKey?: string;
} = {}) {
  const params = useParams<{ workspace: string; document: string }>();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const workspaceSlug = workspaceProp ?? params?.workspace ?? '';
  const resource = resourceProp ?? params?.document ?? '';
  const { workspace } = useMfgNav();

  const ws = useMemo(() => workspace(workspaceSlug), [workspace, workspaceSlug]);

  const [descriptor, setDescriptor] = useState<MfgDescriptor | null>(null);
  const [options, setOptions] = useState<Record<string, MfgLinkOption[]>>({});
  const [rows, setRows] = useState<MfgRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [department, setDepartment] = useState('');
  const [printingId, setPrintingId] = useState('');

  useMfgPaneReady(paneKey, !loading && (Boolean(descriptor) || Boolean(error)));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const meta = await mfgWorkspaceService.documentMeta(resource);
      setDescriptor(meta.descriptor);
      setOptions(meta.options || {});
      const data = await mfgWorkspaceService.list(resource, {
        search: search || undefined,
        status: status || undefined,
        from: from || undefined,
        to: to || undefined,
        department: department || undefined,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE
      });
      setRows(data.rows);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this list');
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [resource, search, status, from, to, department, page]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(0);
  }, [resource, search, status, from, to, department]);

  // Settings (and other singletons) open as a single form, not a list.
  useEffect(() => {
    if (!descriptor?.readOnly || loading || !rows.length) return;
    const id = String(rows[0].id || '');
    if (id) window.location.replace(`/manufacturing/${workspaceSlug}/${resource}/${id}`);
  }, [descriptor, loading, rows, workspaceSlug, resource]);

  if (!descriptor) {
    return (
      <HRPage>
        <HRCard title={resource || 'Document'}>
          {loading ? (
            <p className="text-sm text-[#7A8FA6]">Loading…</p>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#1A1A2E]">{error || 'This Manufacturing document is not available.'}</p>
              {ws && (
                <Link href={`/manufacturing/${ws.slug}`} className="text-xs font-bold text-[#014582] hover:underline">
                  Back to {ws.label}
                </Link>
              )}
            </div>
          )}
        </HRCard>
      </HRPage>
    );
  }

  const columns = descriptor.columns.length ? descriptor.columns : ['id'];
  const canPrint = resource === 'bom';
  const columnLabels = [
    ...columns.map(
      (column) =>
        descriptor.fields.find((field) => field.n === column)?.l ||
        column.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    ),
    ...(canPrint ? ['Print'] : []),
  ];

  const printBom = async (id: string) => {
    if (!id) return;
    setPrintingId(id);
    try {
      const detail = await mfgWorkspaceService.detail('bom', id);
      await PDFService.printManufacturingPdf(bomPrintSpec(detail.row));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not print');
    } finally {
      setPrintingId('');
    }
  };

  return (
    <HRPage>
      <div className="mb-3 flex items-start justify-between gap-4 border-b border-[#e2e2e2] pb-3">
        <div>
          <p className="text-[11px] text-[#7c7c7c]">{ws?.label || descriptor.workspace}</p>
          <h1 className="flex items-center gap-2 text-[18px] font-semibold text-[#171717]">
            <Layers className="h-4 w-4 text-[#525252]" />
            {descriptor.doctype}
          </h1>
          <p className="mt-0.5 text-[12px] text-[#7c7c7c]">
            {total.toLocaleString()} record{total === 1 ? '' : 's'}
          </p>
        </div>
        {!descriptor.readOnly && (
          <HRActionButton href={`${pathname}/new`} icon={Plus}>
            Add {descriptor.doctype}
          </HRActionButton>
        )}
      </div>

      <HRToolbar search={search} setSearch={setSearch} placeholder={`Filter by ${descriptor.search.join(', ') || 'name'}…`} />

      {descriptor.filters && (
        <HrFilterBar
          descriptor={descriptor as import('@/lib/hr-workspace-service').HrDescriptor}
          options={options}
          status={status}
          setStatus={setStatus}
          from={from}
          setFrom={setFrom}
          to={to}
          setTo={setTo}
          department={department}
          setDepartment={setDepartment}
        />
      )}

      {error && (
        <div className="mb-3 rounded border border-[#f5c2c2] bg-[#fff5f5] px-3 py-2 text-[12px] font-medium text-[#e24c4c]">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded border border-[#e2e2e2] bg-white">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-[12px] text-[#7c7c7c]">
            {loading ? 'Loading…' : `No ${descriptor.doctype} found`}
          </p>
        ) : (
          <HRTable columns={columnLabels}>
            {rows.map((row) => (
              <HRTableRow key={row.id}>
                {columns.map((column, index) => (
                  <HRTableCell key={column}>
                    {index === 0 ? (
                      <Link href={`${pathname}/${row.id}`} className="font-medium text-[#0289f7] hover:underline">
                        {displayValue(row, column, descriptor, options)}
                      </Link>
                    ) : column === 'status' ? (
                      <HRStatusBadge status={String(row.status || '')} />
                    ) : (
                      displayValue(row, column, descriptor, options)
                    )}
                  </HRTableCell>
                ))}
                {canPrint && (
                  <HRTableCell>
                    <button
                      type="button"
                      title="Print"
                      disabled={printingId === String(row.id)}
                      onClick={() => void printBom(String(row.id))}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-1 text-[12px] font-medium text-[#0289f7] hover:bg-[#F0F4F8] disabled:opacity-50"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      {printingId === String(row.id) ? 'Printing…' : 'Print'}
                    </button>
                  </HRTableCell>
                )}
              </HRTableRow>
            ))}
          </HRTable>
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-between mt-4">
          <p className="text-xs text-[#52677E]">
            Showing {page * PAGE_SIZE + 1}–{Math.min(total, (page + 1) * PAGE_SIZE)} of {total}
          </p>
          <div className="flex gap-2">
            <HRActionButton variant="secondary" onClick={() => setPage((p) => Math.max(0, p - 1))} className={page === 0 ? 'opacity-40 pointer-events-none' : ''}>
              Previous
            </HRActionButton>
            <HRActionButton
              variant="secondary"
              onClick={() => setPage((p) => p + 1)}
              className={(page + 1) * PAGE_SIZE >= total ? 'opacity-40 pointer-events-none' : ''}
            >
              Next
            </HRActionButton>
          </div>
        </div>
      )}
    </HRPage>
  );
}

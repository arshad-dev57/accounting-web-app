'use client';

// Manufacturing form view. Fields and workflow buttons come from backend
// document metadata; lifecycle transitions run server-side.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Check, Clock, Printer, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { HRActionButton, HRCard, HRPage, HRStatusBadge, HRWorkflowNotice } from '@/hr/ui';
import { HrDocumentFields, errorsByField, useFetchFrom, useFormValues } from '@/hr/components/hr-document-form';
import { DocWorkspaceProvider } from '@/lib/doc-workspace-context';
import { bomPrintSpec, jobCardPrintSpec, workOrderPrintSpec } from '@/lib/pdf-manufacturing-document';
import { MfgWorkOrderMaterials } from '../../../_components/MfgWorkOrderMaterials';
import { MfgWorkOrderCosting } from '../../../_components/MfgWorkOrderCosting';
import { MfgJobCardCosting } from '../../../_components/MfgJobCardCosting';
import { PDFService } from '@/lib/pdf-service';
import { isRequired, isVisible } from '@/lib/hr-field-conditions';
import {
  MfgApiError,
  mfgWorkspaceService,
  type MfgDescriptor,
  type MfgLinkOption,
  type MfgRecordMeta,
  type MfgRow
} from '@/lib/mfg-workspace-service';

const NEW_RECORD = 'new';

// Stable placeholder for the window before the metadata arrives: a fresh object
// here would rebuild `reset` on every render and re-trigger the effect below.
const EMPTY_DESCRIPTOR = { fields: [], resource: '' } as unknown as MfgDescriptor;

/** Provider must wrap hooks that call useDocWorkspace (fetch_from link details). */
export default function MfgDocumentFormPage() {
  return (
    <DocWorkspaceProvider service={mfgWorkspaceService}>
      <MfgDocumentFormInner />
    </DocWorkspaceProvider>
  );
}

function MfgDocumentFormInner() {
  const params = useParams<{ workspace: string; document: string; recordId: string }>();
  const router = useRouter();
  const workspaceSlug = params?.workspace || '';
  const resource = params?.document || '';
  const recordId = params?.recordId || NEW_RECORD;
  const isNew = recordId === NEW_RECORD;

  const [descriptor, setDescriptor] = useState<MfgDescriptor | null>(null);
  const [options, setOptions] = useState<Record<string, MfgLinkOption[]>>({});
  const [row, setRow] = useState<MfgRow | null>(null);
  const [recordMeta, setRecordMeta] = useState<MfgRecordMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const meta = await mfgWorkspaceService.documentMeta(resource);
      setDescriptor(meta.descriptor);
      setOptions(meta.options || {});
      if (!isNew) {
        const detail = await mfgWorkspaceService.detail(resource, recordId);
        setRow(detail.row);
        setRecordMeta(detail.meta);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this record');
    } finally {
      setLoading(false);
    }
  }, [resource, recordId, isNew]);

  useEffect(() => {
    void load();
  }, [load]);

  const { values, setValue, reset } = useFormValues(descriptor || EMPTY_DESCRIPTOR, row, isNew);
  const changeField = useFetchFrom(descriptor || EMPTY_DESCRIPTOR, setValue);

  // the record loads after the descriptor, so the form has to pick up its values
  useEffect(() => {
    reset();
  }, [reset]);

  // Default company link to the active company on new documents.
  useEffect(() => {
    if (!isNew || !descriptor) return;
    const companyField = descriptor.fields.find((field) => field.t === 'company');
    if (!companyField) return;
    const companyOptions = options.company || [];
    if (!companyOptions.length) return;
    setValue(companyField.n, companyOptions[0].id);
  }, [isNew, descriptor, options, setValue]);

  // Work Order: when Item changes, reload BOM + Routing options for that product
  // and auto-pick recipe / routing / warehouses / Qty To Manufacture (from BOM qty).
  useEffect(() => {
    if (resource !== 'work-order' || !descriptor) return;
    const productId = String(values.productId || '');
    if (!productId) return;
    let cancelled = false;
    (async () => {
      try {
        const [boms, routings, defaults] = await Promise.all([
          mfgWorkspaceService.linkOptions(`bom?productId=${encodeURIComponent(productId)}`),
          mfgWorkspaceService.linkOptions(`routing?productId=${encodeURIComponent(productId)}`),
          mfgWorkspaceService.productDefaults(productId).catch(() => null)
        ]);
        if (cancelled) return;
        setOptions((prev) => ({
          ...prev,
          bom: boms,
          routing: routings
        }));
        type BomOpt = MfgLinkOption & {
          status?: string;
          routingId?: string;
          quantity?: number;
          isDefault?: boolean;
        };
        const bomOpts = boms as BomOpt[];
        const activeBom =
          bomOpts.find((o) => o.isDefault && String(o.status || '') === 'Active') ||
          bomOpts.find((o) => String(o.status || '') === 'Active') ||
          bomOpts.find((o) => o.isDefault) ||
          bomOpts[0];
        const activeRouting =
          routings.find((o) => String((o as { status?: string }).status || '') === 'Active') ||
          routings[0];
        // On item change always bind the matching BOM / routing (new docs).
        if (activeBom && (isNew || !values.bomId)) setValue('bomId', activeBom.id);
        if (activeRouting && (isNew || !values.routingId)) setValue('routingId', activeRouting.id);
        const bomRouting = activeBom?.routingId;
        if (bomRouting && (isNew || !values.routingId)) setValue('routingId', bomRouting);

        const bomDefaults = defaults?.bom;
        if (bomDefaults?.routingId && (isNew || !values.routingId)) {
          setValue('routingId', bomDefaults.routingId);
        }
        if (bomDefaults?.defaultSourceWarehouse && !values.sourceWarehouseId) {
          setValue('sourceWarehouseId', bomDefaults.defaultSourceWarehouse);
        }
        if (bomDefaults?.defaultTargetWarehouse && !values.finishedGoodsWarehouseId) {
          setValue('finishedGoodsWarehouseId', bomDefaults.defaultTargetWarehouse);
        }
        // Qty To Manufacture ← BOM output quantity (same as BOM form "Quantity")
        const bomQty = Number(activeBom?.quantity ?? bomDefaults?.quantity ?? 0);
        if (isNew && bomQty > 0) {
          setValue('plannedQuantity', bomQty);
        }
        // Fall back to first warehouse option when BOM has no defaults
        const warehouses = options.warehouse || [];
        if (!values.sourceWarehouseId && warehouses[0]) setValue('sourceWarehouseId', warehouses[0].id);
        if (!values.finishedGoodsWarehouseId && warehouses[0]) {
          setValue('finishedGoodsWarehouseId', warehouses[0].id);
        }
      } catch {
        /* keep prior options */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to product pick
  }, [resource, descriptor, values.productId, setValue, isNew]);

  // Work Order: if user switches BOM, refresh Qty To Manufacture from that BOM's quantity.
  useEffect(() => {
    if (resource !== 'work-order' || !isNew) return;
    const bomId = String(values.bomId || '');
    if (!bomId) return;
    const match = (options.bom || []).find((o) => o.id === bomId) as
      | (MfgLinkOption & { quantity?: number })
      | undefined;
    const bomQty = Number(match?.quantity ?? 0);
    if (bomQty > 0) setValue('plannedQuantity', bomQty);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react to BOM pick only
  }, [resource, isNew, values.bomId, options.bom, setValue]);

  // Job Card: Work Order pick → Operation list, BOM raw materials, QI template.
  useEffect(() => {
    if (resource !== 'job-card' || !descriptor) return;
    const workOrderId = String(values.productionOrderId || '');
    if (!workOrderId) return;
    let cancelled = false;
    (async () => {
      try {
        const qty = Number(values.plannedQuantity || 0) || undefined;
        const defaults = await mfgWorkspaceService.jobCardDefaults(workOrderId, qty);
        if (cancelled) return;
        const opNames = (defaults.operations || []).map((o) => o.name).filter(Boolean);
        const currentOp = String(values.operationName || '').trim();
        const selectOps = [
          ...new Set(
            [...(opNames.length ? opNames : ['Manufacture']), currentOp].filter(Boolean)
          )
        ];
        setDescriptor((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            fields: prev.fields.map((field) =>
              field.n === 'operationName'
                ? {
                    ...field,
                    t: 'select',
                    o: selectOps,
                    hint: defaults.operations?.length
                      ? 'From Work Order routing / BOM operations'
                      : 'No routing on this Work Order — using Manufacture'
                  }
                : field.n === 'qualityInspectionTemplate'
                  ? {
                      ...field,
                      hint:
                        defaults.qualityInspectionHint ||
                        field.hint ||
                        undefined
                    }
                  : field
            )
          };
        });
        if (isNew && !values.operationName) {
          setValue('operationName', defaults.defaultOperation || selectOps[0] || 'Manufacture');
        }
        if (defaults.defaultWorkCenterId && (isNew || !values.workCenterId)) {
          setValue('workCenterId', defaults.defaultWorkCenterId);
        }
        if (defaults.plannedQuantity != null && (isNew || !Number(values.plannedQuantity))) {
          setValue('plannedQuantity', defaults.plannedQuantity);
        }
        if (defaults.stockUom) setValue('stockUom', defaults.stockUom);
        if (defaults.sourceWarehouseId && !values.sourceWarehouse) {
          setValue('sourceWarehouse', defaults.sourceWarehouseId);
        }
        if (defaults.wipWarehouseId && !values.wipWarehouse) {
          setValue('wipWarehouse', defaults.wipWarehouseId);
        }
        if (defaults.finishedGoodsWarehouseId && !values.targetWarehouse) {
          setValue('targetWarehouse', defaults.finishedGoodsWarehouseId);
        }
        if (defaults.bomId) setValue('bomNo', defaults.bomId);
        if (defaults.productId) {
          setValue('finishedGood', defaults.productId);
          setValue('productionItem', defaults.productId);
        }
        if (defaults.productName) setValue('itemName', defaults.productName);
        setValue('salesOrderReference', defaults.salesOrderReference || '');
        // Raw materials always refresh from BOM/reservations on WO change (create form)
        if (isNew) {
          setValue('items', defaults.items || []);
          setValue('qualityInspectionTemplate', defaults.qualityInspectionTemplate || '');
        } else if (!Array.isArray(values.items) || (values.items as unknown[]).length === 0) {
          setValue('items', defaults.items || []);
        }
        if (defaults.defaultOperation && defaults.operations?.[0]?.timeRequired) {
          setValue('timeRequired', defaults.operations[0].timeRequired);
        }
      } catch {
        /* keep prior form values */
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- react to Work Order pick
  }, [resource, descriptor?.resource, values.productionOrderId, isNew, setValue]);

  // Job Card: when Operation changes, bind workstation from routing op defaults.
  useEffect(() => {
    if (resource !== 'job-card' || !isNew) return;
    const opName = String(values.operationName || '');
    const workOrderId = String(values.productionOrderId || '');
    if (!opName || !workOrderId) return;
    let cancelled = false;
    (async () => {
      try {
        const defaults = await mfgWorkspaceService.jobCardDefaults(workOrderId);
        if (cancelled) return;
        const match = (defaults.operations || []).find((o) => o.name === opName);
        if (match?.workCenterId) setValue('workCenterId', match.workCenterId);
        if (match?.timeRequired != null) setValue('timeRequired', match.timeRequired);
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resource, isNew, values.operationName, values.productionOrderId, setValue]);

  // Department defaults Parent Department to the root "All Departments" group.
  useEffect(() => {
    if (!isNew || !descriptor || resource !== 'department') return;
    const parentField = descriptor.fields.find((field) => field.n === 'parentId');
    if (!parentField) return;
    const key =
      parentField.linkQuery && Object.keys(parentField.linkQuery).length
        ? `department?${Object.entries(parentField.linkQuery)
            .map(([k, v]) => `${k}=${v === true ? 'true' : v === false ? 'false' : String(v)}`)
            .join('&')}`
        : 'department';
    const groups = options[key] || options.department || [];
    const root = groups.find((o) => /^all departments$/i.test(o.label)) || groups[0];
    if (root) setValue('parentId', root.id);
  }, [isNew, descriptor, options, resource, setValue]);

  const editable = useMemo(() => {
    if (isNew) return true;
    if (!descriptor?.statuses || !row) return true;
    const status = String(row.status || '');
    // Job cards stay editable while running so qty / time logs can be maintained
    if (resource === 'job-card') {
      return ['Pending', 'Open', 'Work In Progress', 'On Hold', 'Material Transferred', 'To Manufacture'].includes(
        status
      );
    }
    // Lock document fields once it moves out of its draft state
    return status === descriptor.statuses[0];
  }, [isNew, descriptor, row, resource]);

  const title = useMemo(() => {
    if (!descriptor) return '';
    if (isNew) return `New ${descriptor.doctype}`;
    const field = descriptor.titleField;
    const value = field ? row?.[field] : undefined;
    return value ? String(value) : `${descriptor.doctype} ${String(row?.id || '').slice(-6)}`;
  }, [descriptor, isNew, row]);

  const buildPayload = () => {
    if (!descriptor) return {};
    const payload: Record<string, unknown> = {};
    for (const field of descriptor.fields) {
      if (field.ro || String(field.t).startsWith('computed')) continue;
      if (field.n === 'status' && descriptor.statuses) continue;
      // a field the conditions hide is not sent, matching the write path
      if (!isVisible(field, values)) continue;
      if (values[field.n] === '' && !isRequired(field, values)) continue;
      payload[field.n] = values[field.n];
    }
    return payload;
  };

  const submit = async () => {
    if (!descriptor) return;
    setSaving(true);
    setFieldErrors({});
    try {
      const payload = buildPayload();
      if (isNew) {
        const created = await mfgWorkspaceService.create(resource, payload);
        toast.success(`${descriptor.doctype} created`);
        // Reopen the saved document so workflow buttons become visible.
        router.push(`/manufacturing/${workspaceSlug}/${resource}/${created.id}`);
      } else {
        const saved = await mfgWorkspaceService.update(resource, recordId, payload);
        if (saved) setRow(saved);
        toast.success('Saved');
        await load();
      }
    } catch (err) {
      if (err instanceof MfgApiError) {
        setFieldErrors(errorsByField(err.errors));
        toast.error(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : 'Could not save');
      }
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (key: string, label: string) => {
    if (!resource || isNew) return;
    setSaving(true);
    setFieldErrors({});
    try {
      // Persist workstation / overhead edits before Submit so costing is not
      // recalculated from the last saved snapshot.
      if (editable && descriptor && !descriptor.readOnly) {
        const saved = await mfgWorkspaceService.update(resource, recordId, buildPayload());
        if (saved) setRow(saved);
      }
      await mfgWorkspaceService.runAction(resource, recordId, key, {});
      toast.success(`${label} applied`);
      await load();
    } catch (err) {
      if (err instanceof MfgApiError) {
        setFieldErrors(errorsByField(err.errors));
        toast.error(err.message);
      } else {
        toast.error(err instanceof Error ? err.message : `Could not ${label.toLowerCase()}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const runButton = async (key: string, label: string) => {
    if (!resource || isNew) return;
    setSaving(true);
    try {
      await mfgWorkspaceService.runButton(resource, recordId, key, {});
      toast.success(`${label} applied`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not run ${label}`);
    } finally {
      setSaving(false);
    }
  };

  const printDocument = async () => {
    if (!row) return;
    const spec = resource === 'work-order'
      ? workOrderPrintSpec(row)
      : resource === 'job-card'
        ? jobCardPrintSpec(row)
        : resource === 'bom'
          ? bomPrintSpec(row)
          : null;
    if (!spec) return;
    setSaving(true);
    try {
      await PDFService.printManufacturingPdf(spec);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not print');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!descriptor || isNew) return;
    if (!window.confirm(`Delete this ${descriptor.doctype}?`)) return;
    setSaving(true);
    try {
      await mfgWorkspaceService.remove(resource, recordId);
      toast.success('Deleted');
      window.location.href = `/manufacturing/${workspaceSlug}/${resource}`;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete');
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <HRPage>
        <HRCard>{<p className="text-sm text-[#7A8FA6]">Loading…</p>}</HRCard>
      </HRPage>
    );
  }

  if (!descriptor) {
    return (
      <HRPage>
        <HRCard title="Not found">
          <p className="text-sm text-[#1A1A2E]">{error || 'This Manufacturing document is not available.'}</p>
        </HRCard>
      </HRPage>
    );
  }

  const actions: MfgRecordMeta['actions'] =
    recordMeta?.actions || descriptor.actions.map((a) => ({ ...a, available: false, allowed: true }));

  return (
    <HRPage>
      <Link
        href={`/manufacturing/${workspaceSlug}/${resource}`}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#52677E] hover:text-[#014582] mb-3"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to {descriptor.doctype} list
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#7A8FA6]">{descriptor.doctype}</p>
          <h1 className="text-2xl font-extrabold text-[#1A1A2E] flex items-center gap-2">
            {title}
            {!isNew && row?.status && <HRStatusBadge status={String(row.status)} />}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!isNew && (resource === 'work-order' || resource === 'job-card' || resource === 'bom') && (
            <HRActionButton
              variant="secondary"
              icon={Printer}
              onClick={() => void printDocument()}
              className={saving ? 'opacity-60 pointer-events-none' : ''}
            >
              Print
            </HRActionButton>
          )}
          {!descriptor.readOnly && editable && (
            <HRActionButton onClick={() => void submit()} icon={Save} className={saving ? 'opacity-60 pointer-events-none' : ''}>
              {isNew ? 'Create' : 'Save'}
            </HRActionButton>
          )}
          {!isNew &&
            actions.map((action) =>
              action.allowed === false || action.available === false ? null : (
                <HRActionButton
                  key={action.key}
                  variant={action.action === 'approve' ? 'primary' : 'secondary'}
                  icon={action.action === 'approve' ? Check : Clock}
                  onClick={() => void runAction(action.key, action.label)}
                  className={saving ? 'opacity-60 pointer-events-none' : ''}
                >
                  {action.label}
                </HRActionButton>
              )
            )}
          {!isNew &&
            (recordMeta?.buttons || descriptor.buttons || []).map((button) => (
              <HRActionButton
                key={button.key}
                variant="secondary"
                onClick={() => void runButton(button.key, button.label)}
                className={saving ? 'opacity-60 pointer-events-none' : ''}
              >
                {button.label}
              </HRActionButton>
            ))}
          {!isNew && !descriptor.readOnly && (
            <button
              type="button"
              onClick={() => void remove()}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#E74C3C] border border-[#E74C3C]/30 hover:bg-[#E74C3C]/5"
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-[#E74C3C]/30 bg-[#E74C3C]/5 px-4 py-3 text-xs font-semibold text-[#E74C3C]">
          {error}
        </div>
      )}

      {!isNew && !editable && (
        <HRWorkflowNotice
          tone="amber"
          title={`${descriptor.doctype} is ${row?.status}`}
          detail={
            resource === 'work-order'
              ? 'This work order is locked for editing. Use Start, Issue Materials, or Complete to continue, or Cancel to stop it.'
              : String(row?.status) === 'Obsolete'
                ? `This ${descriptor.doctype} is obsolete and cannot be edited.`
                : actions.some((action) => action.key === 'cancel' && action.available !== false && action.allowed !== false)
                  ? 'This document is locked. Cancel it first if you need to make changes.'
                  : 'This document is locked.'
          }
        />
      )}

      {descriptor.employeeScoped && !isNew && row?.employeeName ? (
        <p className="mb-3 text-xs text-[#52677E]">
          Employee: <span className="font-bold text-[#1A1A2E]">{String(row.employeeName)}</span>
          {row.employeeCode ? ` (${String(row.employeeCode)})` : ''}
        </p>
      ) : null}

      {resource === 'bom' && Array.isArray(row?.plannedCostWarnings) && row.plannedCostWarnings.length ? (
        <div className="mb-4">
          <HRWorkflowNotice
            tone="amber"
            title="Planned cost is incomplete"
            detail={(row.plannedCostWarnings as string[]).join(' ')}
          />
        </div>
      ) : null}

      <HRCard title={isNew ? `${descriptor.doctype} details` : title}>
        <HrDocumentFields
          descriptor={descriptor as import('@/lib/hr-workspace-service').HrDescriptor}
          values={values}
          setValue={changeField}
          optionsByTarget={options}
          errors={fieldErrors}
          disabled={!editable || descriptor.readOnly || saving}
          isNew={isNew}
          onLinkOptionCreated={(target, option) => {
            setOptions((prev) => {
              const current = prev[target] || [];
              if (current.some((o) => o.id === option.id)) return prev;
              return { ...prev, [target]: [option, ...current] };
            });
          }}
        />
      </HRCard>

      {!isNew && resource === 'work-order' && row ? (
        <MfgWorkOrderMaterials row={row} onSaved={() => void load()} />
      ) : null}

      {!isNew && resource === 'work-order' && row ? (
        <MfgWorkOrderCosting row={row} onSaved={() => void load()} />
      ) : null}

      {!isNew && resource === 'job-card' && row ? (
        <MfgJobCardCosting row={row} />
      ) : null}

      {!isNew ? (
        <MfgFormTimeline resource={resource} recordId={recordId} row={row} />
      ) : null}
    </HRPage>
  );
}

function relativeWhen(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString();
}

function activityLine(item: { action: string; detail: string; actorName: string; createdAt: string }): string {
  const when = relativeWhen(item.createdAt);
  if (item.action === 'comment') return `${item.actorName} commented · ${when}`;
  if (item.action === 'create') return `${item.actorName} created this · ${when}`;
  if (item.action === 'update') return `${item.actorName} last edited this · ${when}`;
  if (item.action === 'delete') return `${item.actorName} deleted this · ${when}`;
  return `${item.actorName} ${item.action}${item.detail ? `: ${item.detail}` : ''} · ${when}`;
}

function MfgFormTimeline({
  resource,
  recordId,
  row
}: {
  resource: string;
  recordId: string;
  row: MfgRow | null;
}) {
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [activity, setActivity] = useState<
    { id: string; action: string; detail: string; actorName: string; createdAt: string }[]
  >([]);
  const [comments, setComments] = useState<
    { id: string; detail: string; actorName: string; createdAt: string }[]
  >([]);

  const load = useCallback(async () => {
    try {
      const data = await mfgWorkspaceService.timeline(resource, recordId);
      setActivity(data.activity || []);
      setComments(data.comments || []);
    } catch {
      // fall back to created/updated stamps on the row
      const fallback: { id: string; action: string; detail: string; actorName: string; createdAt: string }[] = [];
      if (row?.updatedAt) {
        fallback.push({
          id: 'updated',
          action: 'update',
          detail: '',
          actorName: 'User',
          createdAt: String(row.updatedAt)
        });
      }
      if (row?.createdAt) {
        fallback.push({
          id: 'created',
          action: 'create',
          detail: '',
          actorName: 'User',
          createdAt: String(row.createdAt)
        });
      }
      setActivity(fallback);
      setComments([]);
    }
  }, [resource, recordId, row]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitComment = async () => {
    const text = comment.trim();
    if (!text) return;
    setSaving(true);
    try {
      const data = await mfgWorkspaceService.addComment(resource, recordId, text);
      setActivity(data.activity || []);
      setComments(data.comments || []);
      setComment('');
      toast.success('Comment added');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add comment');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
      <HRCard title="Comments">
        <div className="space-y-3">
          {comments.length === 0 ? (
            <p className="text-[12.5px] text-[#9c9c9c]">No comments yet</p>
          ) : (
            <ul className="space-y-2">
              {comments.map((item) => (
                <li key={item.id} className="rounded border border-[#e2e2e2] bg-[#fafafa] px-3 py-2">
                  <p className="text-[12.5px] text-[#171717] whitespace-pre-wrap">{item.detail}</p>
                  <p className="mt-1 text-[11px] text-[#7c7c7c]">
                    {item.actorName} · {relativeWhen(item.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <textarea
            rows={3}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Type a comment"
            className="h-auto w-full rounded border border-[#c7c7c7] bg-white px-2.5 py-2 text-[12.5px] text-[#171717] outline-none focus:border-[#014582]"
          />
          <button
            type="button"
            disabled={saving || !comment.trim()}
            onClick={() => void submitComment()}
            className="rounded border border-[#c7c7c7] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#171717] hover:bg-[#f3f3f3] disabled:opacity-50"
          >
            Comment
          </button>
        </div>
      </HRCard>

      <HRCard title="Activity">
        {activity.length === 0 ? (
          <p className="text-[12.5px] text-[#9c9c9c]">No activity yet</p>
        ) : (
          <ul className="space-y-2">
            {activity.map((item) => (
              <li key={item.id} className="text-[12.5px] text-[#525252]">
                {item.action === 'comment' ? (
                  <div>
                    <p className="text-[#171717] whitespace-pre-wrap">{item.detail}</p>
                    <p className="mt-0.5 text-[11px] text-[#7c7c7c]">{activityLine(item)}</p>
                  </div>
                ) : (
                  activityLine(item)
                )}
              </li>
            ))}
          </ul>
        )}
      </HRCard>
    </div>
  );
}

'use client';

import {
  emptyOpticalProfile,
  normalizeOpticalProfile,
  type OpticalEyePower,
  type OpticalProfile,
} from '@/lib/optical-profile';

const inputCls =
  'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-[#014582] focus:border-transparent outline-none bg-gray-50';

function EyeRow({
  label,
  value,
  contacts,
  onChange,
}: {
  label: string;
  value: OpticalEyePower;
  contacts?: boolean;
  onChange: (next: OpticalEyePower) => void;
}) {
  const set = (key: keyof OpticalEyePower, next: string) => onChange({ ...value, [key]: next });
  return (
    <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
      <div className="col-span-2 md:col-span-6 text-xs font-semibold text-gray-600">{label}</div>
      <label className="text-[11px] text-gray-500">
        SPH
        <input className={inputCls} value={value.sph || ''} onChange={(e) => set('sph', e.target.value)} placeholder="-1.25" />
      </label>
      <label className="text-[11px] text-gray-500">
        CYL
        <input className={inputCls} value={value.cyl || ''} onChange={(e) => set('cyl', e.target.value)} placeholder="-0.50" />
      </label>
      <label className="text-[11px] text-gray-500">
        AXIS
        <input className={inputCls} value={value.axis || ''} onChange={(e) => set('axis', e.target.value)} placeholder="180" />
      </label>
      <label className="text-[11px] text-gray-500">
        ADD
        <input className={inputCls} value={value.add || ''} onChange={(e) => set('add', e.target.value)} placeholder="+2.00" />
      </label>
      {contacts ? (
        <>
          <label className="text-[11px] text-gray-500">
            BC
            <input className={inputCls} value={value.bc || ''} onChange={(e) => set('bc', e.target.value)} placeholder="8.6" />
          </label>
          <label className="text-[11px] text-gray-500">
            DIA
            <input className={inputCls} value={value.dia || ''} onChange={(e) => set('dia', e.target.value)} placeholder="14.2" />
          </label>
        </>
      ) : (
        <>
          <label className="text-[11px] text-gray-500">
            PD
            <input className={inputCls} value={value.pd || ''} onChange={(e) => set('pd', e.target.value)} placeholder="31" />
          </label>
          <label className="text-[11px] text-gray-500">
            VA
            <input className={inputCls} value={value.va || ''} onChange={(e) => set('va', e.target.value)} placeholder="6/6" />
          </label>
        </>
      )}
    </div>
  );
}

export function OpticalCustomerFields({
  value,
  onChange,
}: {
  value?: OpticalProfile | null;
  onChange: (next: OpticalProfile) => void;
}) {
  const profile = normalizeOpticalProfile(value || emptyOpticalProfile());
  const glasses = profile.glasses || {};
  const contacts = profile.contactLenses || {};

  const patch = (next: Partial<OpticalProfile>) => onChange({ ...profile, ...next });

  return (
    <div className="border-t border-gray-100 pt-4 space-y-4">
      <div>
        <h4 className="text-sm font-semibold text-gray-800">Optical details</h4>
        <p className="text-xs text-gray-500 mt-1">
          Frame glasses, contact lenses, SPH / CYL / AXIS and prescription. These appear when the customer is searched.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="text-sm font-semibold text-gray-700">
          Date of birth
          <input type="date" className={`${inputCls} mt-1.5`} value={profile.dateOfBirth || ''} onChange={(e) => patch({ dateOfBirth: e.target.value })} />
        </label>
        <label className="text-sm font-semibold text-gray-700">
          PD (mm)
          <input className={`${inputCls} mt-1.5`} value={profile.pd || ''} onChange={(e) => patch({ pd: e.target.value })} placeholder="62" />
        </label>
        <label className="text-sm font-semibold text-gray-700">
          Last eye exam
          <input type="date" className={`${inputCls} mt-1.5`} value={profile.lastEyeExamDate || ''} onChange={(e) => patch({ lastEyeExamDate: e.target.value })} />
        </label>
        <label className="text-sm font-semibold text-gray-700">
          Next eye exam
          <input type="date" className={`${inputCls} mt-1.5`} value={profile.nextEyeExamDate || ''} onChange={(e) => patch({ nextEyeExamDate: e.target.value })} />
        </label>
        <label className="text-sm font-semibold text-gray-700">
          Doctor / optometrist
          <input className={`${inputCls} mt-1.5`} value={profile.doctorName || ''} onChange={(e) => patch({ doctorName: e.target.value })} />
        </label>
        <label className="text-sm font-semibold text-gray-700">
          Clinic
          <input className={`${inputCls} mt-1.5`} value={profile.clinicName || ''} onChange={(e) => patch({ clinicName: e.target.value })} />
        </label>
      </div>

      <div className="rounded-xl border border-gray-100 bg-slate-50 p-3 space-y-3">
        <h5 className="text-sm font-semibold text-gray-800">Frame / glasses prescription</h5>
        <EyeRow label="Right eye (OD)" value={glasses.od || {}} onChange={(od) => patch({ glasses: { ...glasses, od } })} />
        <EyeRow label="Left eye (OS)" value={glasses.os || {}} onChange={(os) => patch({ glasses: { ...glasses, os } })} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-gray-700">
            Lens type
            <select
              className={`${inputCls} mt-1.5`}
              value={glasses.lensType || ''}
              onChange={(e) => patch({ glasses: { ...glasses, lensType: e.target.value } })}
            >
              <option value="">Select</option>
              <option>Single Vision</option>
              <option>Bifocal</option>
              <option>Progressive</option>
              <option>Plano / Fashion</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Lens material
            <select
              className={`${inputCls} mt-1.5`}
              value={glasses.lensMaterial || ''}
              onChange={(e) => patch({ glasses: { ...glasses, lensMaterial: e.target.value } })}
            >
              <option value="">Select</option>
              <option>CR-39</option>
              <option>Polycarbonate</option>
              <option>Hi-index</option>
              <option>Trivex</option>
              <option>Glass</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Coating
            <input className={`${inputCls} mt-1.5`} value={glasses.coating || ''} onChange={(e) => patch({ glasses: { ...glasses, coating: e.target.value } })} placeholder="ARC, Blue cut, Photochromic" />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Frame brand
            <input className={`${inputCls} mt-1.5`} value={glasses.frameBrand || ''} onChange={(e) => patch({ glasses: { ...glasses, frameBrand: e.target.value } })} />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Frame model
            <input className={`${inputCls} mt-1.5`} value={glasses.frameModel || ''} onChange={(e) => patch({ glasses: { ...glasses, frameModel: e.target.value } })} />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Frame color
            <input className={`${inputCls} mt-1.5`} value={glasses.frameColor || ''} onChange={(e) => patch({ glasses: { ...glasses, frameColor: e.target.value } })} />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Frame size
            <input className={`${inputCls} mt-1.5`} value={glasses.frameSize || ''} onChange={(e) => patch({ glasses: { ...glasses, frameSize: e.target.value } })} placeholder="52-18-140" />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Frame material
            <input className={`${inputCls} mt-1.5`} value={glasses.frameMaterial || ''} onChange={(e) => patch({ glasses: { ...glasses, frameMaterial: e.target.value } })} placeholder="Acetate, Metal, TR90" />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-slate-50 p-3 space-y-3">
        <h5 className="text-sm font-semibold text-gray-800">Contact lens prescription</h5>
        <EyeRow contacts label="Right eye (OD)" value={contacts.od || {}} onChange={(od) => patch({ contactLenses: { ...contacts, od } })} />
        <EyeRow contacts label="Left eye (OS)" value={contacts.os || {}} onChange={(os) => patch({ contactLenses: { ...contacts, os } })} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm font-semibold text-gray-700">
            Brand
            <input className={`${inputCls} mt-1.5`} value={contacts.brand || ''} onChange={(e) => patch({ contactLenses: { ...contacts, brand: e.target.value } })} />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Replacement
            <select
              className={`${inputCls} mt-1.5`}
              value={contacts.replacement || ''}
              onChange={(e) => patch({ contactLenses: { ...contacts, replacement: e.target.value } })}
            >
              <option value="">Select</option>
              <option>Daily</option>
              <option>Bi-weekly</option>
              <option>Monthly</option>
              <option>Yearly</option>
            </select>
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Wear schedule
            <input className={`${inputCls} mt-1.5`} value={contacts.wearSchedule || ''} onChange={(e) => patch({ contactLenses: { ...contacts, wearSchedule: e.target.value } })} placeholder="Daily wear" />
          </label>
          <label className="text-sm font-semibold text-gray-700">
            Solution
            <input className={`${inputCls} mt-1.5`} value={contacts.solution || ''} onChange={(e) => patch({ contactLenses: { ...contacts, solution: e.target.value } })} />
          </label>
        </div>
      </div>

      <label className="block text-sm font-semibold text-gray-700">
        Optical notes
        <textarea
          rows={2}
          className={`${inputCls} mt-1.5 resize-none`}
          value={profile.notes || ''}
          onChange={(e) => patch({ notes: e.target.value })}
          placeholder="Fitting notes, allergies, previous complaints..."
        />
      </label>
    </div>
  );
}

function dash(value?: string) {
  return value && String(value).trim() ? value : '—';
}

function isEmpty(value?: string) {
  return !value || !String(value).trim();
}

function RxTable({
  od,
  os,
  contacts,
}: {
  od?: OpticalEyePower;
  os?: OpticalEyePower;
  contacts?: boolean;
}) {
  const cols: Array<{ key: keyof OpticalEyePower; label: string; hint: string }> = contacts
    ? [
        { key: 'sph', label: 'SPH', hint: 'Sphere' },
        { key: 'cyl', label: 'CYL', hint: 'Cylinder' },
        { key: 'axis', label: 'AXIS', hint: 'Axis' },
        { key: 'add', label: 'ADD', hint: 'Addition' },
        { key: 'bc', label: 'BC', hint: 'Base curve' },
        { key: 'dia', label: 'DIA', hint: 'Diameter' },
      ]
    : [
        { key: 'sph', label: 'SPH', hint: 'Sphere' },
        { key: 'cyl', label: 'CYL', hint: 'Cylinder' },
        { key: 'axis', label: 'AXIS', hint: 'Axis' },
        { key: 'add', label: 'ADD', hint: 'Addition' },
        { key: 'pd', label: 'PD', hint: 'Pupil dist.' },
        { key: 'va', label: 'VA', hint: 'Vision' },
      ];

  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200 bg-slate-50">
            <th className="px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500">Eye</th>
            {cols.map((col) => (
              <th key={col.key} className="px-3 py-2.5 text-center">
                <span className="block text-xs font-bold text-gray-800">{col.label}</span>
                <span className="mt-0.5 block text-[10px] font-medium text-gray-400">{col.hint}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[
            { code: 'OD', label: 'Right eye', eye: od, tone: 'bg-blue-50 text-blue-700', row: 'bg-sky-50/40' },
            { code: 'OS', label: 'Left eye', eye: os, tone: 'bg-emerald-50 text-emerald-700', row: 'bg-white' },
          ].map((row) => (
            <tr key={row.code} className={`border-b border-gray-100 last:border-0 ${row.row}`}>
              <td className="whitespace-nowrap px-3 py-3">
                <div className="flex items-center gap-2">
                  <span className={`inline-flex h-6 min-w-[34px] items-center justify-center rounded-full px-2 text-[11px] font-extrabold ${row.tone}`}>
                    {row.code}
                  </span>
                  <span className="text-xs font-semibold text-gray-500">{row.label}</span>
                </div>
              </td>
              {cols.map((col) => {
                const value = row.eye?.[col.key];
                return (
                  <td
                    key={col.key}
                    className={`px-3 py-3 text-center font-mono text-[15px] font-bold ${isEmpty(value) ? 'text-slate-400' : 'text-gray-900'}`}
                  >
                    {dash(value)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MetaItem({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
      <span className="block text-[11px] font-semibold uppercase tracking-wider text-gray-400">{label}</span>
      <span className="mt-1 block text-sm font-semibold text-gray-800">{dash(value)}</span>
    </div>
  );
}

function SpecCard({ title, items }: { title: string; items: Array<[string, string | undefined]> }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3">
      <h4 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-400">{title}</h4>
      <div className="grid grid-cols-2 gap-2">
        {items.map(([label, value]) => (
          <MetaItem key={label} label={label} value={value} />
        ))}
      </div>
    </div>
  );
}

function SummarySection({
  title,
  hint,
  children,
  embedded,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
  embedded?: boolean;
}) {
  return (
    <section className={embedded ? 'rounded-xl border border-slate-100 bg-slate-50/40 p-4' : 'rounded-2xl border border-gray-100 bg-white p-5 shadow-sm'}>
      <div className="mb-4">
        <h3 className="text-base font-bold text-gray-900">{title}</h3>
        {hint ? <p className="mt-1 text-xs text-gray-500">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function OpticalProfileSummary({
  profile,
  showEmptyTables = false,
  embedded = false,
}: {
  profile?: OpticalProfile | null;
  showEmptyTables?: boolean;
  embedded?: boolean;
}) {
  const data = normalizeOpticalProfile(profile);
  const glasses = data.glasses || {};
  const contacts = data.contactLenses || {};
  const hasGlasses = Boolean(glasses.od?.sph || glasses.os?.sph || glasses.frameBrand || glasses.frameModel || glasses.lensType);
  const hasContacts = Boolean(contacts.od?.sph || contacts.os?.sph || contacts.brand);
  const hasMeta = Boolean(data.doctorName || data.pd || data.notes || data.lastEyeExamDate || data.nextEyeExamDate || data.dateOfBirth || data.clinicName);
  if (!showEmptyTables && !hasGlasses && !hasContacts && !hasMeta) {
    return <p className="text-sm text-gray-400">No optical prescription saved.</p>;
  }

  return (
    <div className="space-y-4 text-sm text-gray-700">
      <SummarySection title="Exam information" hint="Patient visit, doctor and PD" embedded={embedded}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <MetaItem label="Date of birth" value={data.dateOfBirth} />
          <MetaItem label="Last exam" value={data.lastEyeExamDate} />
          <MetaItem label="Next exam" value={data.nextEyeExamDate} />
          <MetaItem label="Doctor / optometrist" value={data.doctorName} />
          <MetaItem label="Clinic" value={data.clinicName} />
          <MetaItem label="PD (mm)" value={data.pd} />
        </div>
      </SummarySection>

      {(showEmptyTables || hasGlasses) && (
        <SummarySection title="Glasses prescription" hint="Right eye OD and left eye OS powers" embedded={embedded}>
          <RxTable od={glasses.od} os={glasses.os} />
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <SpecCard title="Lens" items={[['Type', glasses.lensType], ['Material', glasses.lensMaterial], ['Coating', glasses.coating]]} />
            <SpecCard
              title="Frame"
              items={[
                ['Brand', glasses.frameBrand],
                ['Model', glasses.frameModel],
                ['Color', glasses.frameColor],
                ['Size', glasses.frameSize],
                ['Material', glasses.frameMaterial],
              ]}
            />
          </div>
        </SummarySection>
      )}

      {(showEmptyTables || hasContacts) && (
        <SummarySection title="Contact lens prescription" hint="Right eye OD and left eye OS contact powers" embedded={embedded}>
          <RxTable od={contacts.od} os={contacts.os} contacts />
          <div className="mt-3">
            <SpecCard
              title="Contact lens details"
              items={[
                ['Brand', contacts.brand],
                ['Replacement', contacts.replacement],
                ['Wear schedule', contacts.wearSchedule],
                ['Solution', contacts.solution],
              ]}
            />
          </div>
        </SummarySection>
      )}

      {data.notes ? (
        <SummarySection title="Optical notes" embedded={embedded}>
          <p className="whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-3 text-sm text-gray-700">{data.notes}</p>
        </SummarySection>
      ) : null}

      {Array.isArray(data.history) && data.history.length > 0 ? (
        <SummarySection title="Previous prescriptions" embedded={embedded}>
          <ul className="space-y-2 text-xs text-gray-600">
            {data.history.slice(0, 8).map((entry, index) => (
              <li key={`${entry.savedAt || index}`} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
                <span className="font-semibold text-gray-700">
                  {entry.savedAt ? new Date(entry.savedAt).toLocaleDateString() : 'Earlier'}
                </span>
                {' · '}
                Glasses OD {dash(entry.glasses?.od?.sph)} / OS {dash(entry.glasses?.os?.sph)}
                {entry.contactLenses?.od?.sph || entry.contactLenses?.os?.sph
                  ? ` · CL OD ${dash(entry.contactLenses?.od?.sph)} / OS ${dash(entry.contactLenses?.os?.sph)}`
                  : ''}
                {entry.doctorName ? ` · ${entry.doctorName}` : ''}
              </li>
            ))}
          </ul>
        </SummarySection>
      ) : null}
    </div>
  );
}

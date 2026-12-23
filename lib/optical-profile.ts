export type OpticalEyePower = {
  sph?: string;
  cyl?: string;
  axis?: string;
  add?: string;
  va?: string;
  pd?: string;
  bc?: string;
  dia?: string;
};

export type OpticalGlasses = {
  od?: OpticalEyePower;
  os?: OpticalEyePower;
  lensType?: string;
  lensMaterial?: string;
  coating?: string;
  frameBrand?: string;
  frameModel?: string;
  frameColor?: string;
  frameSize?: string;
  frameMaterial?: string;
};

export type OpticalContacts = {
  od?: OpticalEyePower;
  os?: OpticalEyePower;
  brand?: string;
  replacement?: string;
  wearSchedule?: string;
  solution?: string;
};

export type OpticalHistoryEntry = {
  savedAt?: string;
  lastEyeExamDate?: string;
  doctorName?: string;
  pd?: string;
  glasses?: OpticalGlasses;
  contactLenses?: OpticalContacts;
};

export type OpticalProfile = {
  dateOfBirth?: string;
  lastEyeExamDate?: string;
  nextEyeExamDate?: string;
  doctorName?: string;
  clinicName?: string;
  pd?: string;
  notes?: string;
  glasses?: OpticalGlasses;
  contactLenses?: OpticalContacts;
  history?: OpticalHistoryEntry[];
};

export const EMPTY_EYE: OpticalEyePower = {
  sph: '',
  cyl: '',
  axis: '',
  add: '',
  va: '',
  pd: '',
  bc: '',
  dia: '',
};

export function emptyOpticalProfile(): OpticalProfile {
  return {
    dateOfBirth: '',
    lastEyeExamDate: '',
    nextEyeExamDate: '',
    doctorName: '',
    clinicName: '',
    pd: '',
    notes: '',
    glasses: {
      od: { ...EMPTY_EYE },
      os: { ...EMPTY_EYE },
      lensType: '',
      lensMaterial: '',
      coating: '',
      frameBrand: '',
      frameModel: '',
      frameColor: '',
      frameSize: '',
      frameMaterial: '',
    },
    contactLenses: {
      od: { ...EMPTY_EYE },
      os: { ...EMPTY_EYE },
      brand: '',
      replacement: '',
      wearSchedule: '',
      solution: '',
    },
    history: [],
  };
}

export function normalizeOpticalProfile(raw?: OpticalProfile | null): OpticalProfile {
  const base = emptyOpticalProfile();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    glasses: {
      ...base.glasses,
      ...(raw.glasses || {}),
      od: { ...EMPTY_EYE, ...(raw.glasses?.od || {}) },
      os: { ...EMPTY_EYE, ...(raw.glasses?.os || {}) },
    },
    contactLenses: {
      ...base.contactLenses,
      ...(raw.contactLenses || {}),
      od: { ...EMPTY_EYE, ...(raw.contactLenses?.od || {}) },
      os: { ...EMPTY_EYE, ...(raw.contactLenses?.os || {}) },
    },
    history: Array.isArray(raw.history) ? raw.history : [],
  };
}

export function opticalSummary(profile?: OpticalProfile | null): string {
  if (!profile) return '';
  const g = profile.glasses || {};
  const parts: string[] = [];
  if (g.od?.sph || g.os?.sph) parts.push(`Glasses OD ${g.od?.sph || '—'} / OS ${g.os?.sph || '—'}`);
  if (g.frameBrand || g.frameModel) parts.push([g.frameBrand, g.frameModel].filter(Boolean).join(' '));
  const c = profile.contactLenses || {};
  if (c.od?.sph || c.os?.sph || c.brand) {
    parts.push(`CL ${c.brand || ''} OD ${c.od?.sph || '—'} / OS ${c.os?.sph || '—'}`.trim());
  }
  if (profile.lastEyeExamDate) parts.push(`Exam ${profile.lastEyeExamDate}`);
  return parts.join(' · ');
}

export function hasOpticalData(profile?: OpticalProfile | null): boolean {
  return Boolean(opticalSummary(profile) || profile?.doctorName || profile?.pd || profile?.notes);
}

export function readPosModeFromLocal(): string {
  if (typeof window === 'undefined') return 'retail';
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    return String(user?.posMode || user?.company?.posMode || 'retail').toLowerCase();
  } catch {
    return 'retail';
  }
}

export function isOpticalPosMode(): boolean {
  return readPosModeFromLocal() === 'optical';
}

export type PosMode = 'retail' | 'restaurant' | 'optical';

export type PosRoleOption = {
  value: string;
  label: string;
  description?: string;
};

export const RETAIL_POS_ROLES: PosRoleOption[] = [
  { value: 'user', label: 'User', description: 'General ERP access, no POS register' },
  { value: 'cashier', label: 'Cashier', description: 'Desktop POS register — checkout & shifts' },
  { value: 'manager', label: 'Manager', description: 'Supervise staff and review reports' },
  { value: 'admin', label: 'Admin', description: 'Full access including all locations' },
];

export const RESTAURANT_POS_ROLES: PosRoleOption[] = [
  { value: 'waiter', label: 'Waiter', description: 'Order Pick mobile app — take table orders' },
  { value: 'kitchen', label: 'Kitchen staff', description: 'Kitchen display on desktop POS' },
  { value: 'cashier', label: 'Cashier', description: 'Desktop POS — pay ready orders & checkout' },
  { value: 'user', label: 'User', description: 'General ERP access, no POS register' },
  { value: 'manager', label: 'Manager', description: 'Supervise staff and review reports' },
  { value: 'admin', label: 'Admin', description: 'Full access including all locations' },
];

export function normalizePosMode(posMode?: string | null): PosMode {
  const value = String(posMode || '').toLowerCase();
  if (value === 'restaurant') return 'restaurant';
  if (value === 'optical') return 'optical';
  return 'retail';
}

export function rolesForPosMode(posMode?: string | null): PosRoleOption[] {
  return normalizePosMode(posMode) === 'restaurant' ? RESTAURANT_POS_ROLES : RETAIL_POS_ROLES;
}

export function posModeLabel(posMode?: string | null): string {
  const mode = normalizePosMode(posMode);
  if (mode === 'restaurant') return 'Restaurant / Cafe';
  if (mode === 'optical') return 'Optical / Eyewear';
  return 'Retail / Shop';
}

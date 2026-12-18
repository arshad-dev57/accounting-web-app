export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';

/** HR lands on the HR Setup workspace dashboard (single landing per workspace). */
export default function HRIndex() {
  redirect('/hr/hr-setup');
}

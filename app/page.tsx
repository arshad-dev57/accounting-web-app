export const dynamic = 'force-dynamic';

import { redirect } from 'next/navigation';

const CONFIGURED_MARKETING_URL =
  process.env.NEXT_PUBLIC_MARKETING_URL?.trim().replace(/\/$/, '') || '';

/**
 * Fallback if proxy does not run.
 * Local/on-prem (empty MARKETING_URL or development) → login.
 * Cloud SaaS with marketing URL configured → marketing site.
 */
export default function Home() {
  if (!CONFIGURED_MARKETING_URL || process.env.NODE_ENV === 'development') {
    redirect('/login');
  }
  redirect(CONFIGURED_MARKETING_URL);
}

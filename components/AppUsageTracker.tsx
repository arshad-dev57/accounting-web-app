'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { apiClient } from '../app/lib/api-client';

/** Rare heartbeat only — no per-navigation analytics spam. */
const HEARTBEAT_MS = 30 * 60 * 1000;
const SKIP_PREFIXES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify'];

function shouldTrack(pathname: string | null) {
  if (!pathname) return false;
  return !SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

function hasAuthToken() {
  if (typeof window === 'undefined') return false;
  return Boolean(localStorage.getItem('auth_token'));
}

async function ping(action: 'active' | 'page_view', path: string) {
  if (!hasAuthToken()) return;
  try {
    await apiClient.post('/api/users/activity', {
      action,
      path,
      source: 'web',
      client: 'web',
    });
  } catch {
    // Non-blocking — never interrupt the app for analytics.
  }
}

/**
 * Lightweight presence only.
 * - One page_view when the session starts (not on every route)
 * - Heartbeat every 30 minutes while the tab is visible
 */
export default function AppUsageTracker() {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const startedRef = useRef(false);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    if (!shouldTrack(pathname)) return;
    if (startedRef.current) return;
    startedRef.current = true;
    void ping('page_view', pathname || '/');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const tick = () => {
      if (document.visibilityState === 'hidden') return;
      const path = pathRef.current;
      if (!shouldTrack(path)) return;
      void ping('active', path || '/');
    };

    const id = window.setInterval(tick, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, []);

  return null;
}

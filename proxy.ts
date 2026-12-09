import { NextRequest, NextResponse } from 'next/server';
import {
  LOGOUT_FLAG_COOKIE,
  applyClearedAuthCookies,
  cookieDomain,
} from '@/lib/auth-cookies';
import {
  extractTenantSlugFromHost,
  tenantRootDomain,
} from '@/lib/tenant-host';

/** Explicit marketing site. Empty = on-prem/local (no SaaS marketing redirect). */
const CONFIGURED_MARKETING_URL =
  process.env.NEXT_PUBLIC_MARKETING_URL?.trim().replace(/\/$/, '') || '';

function isLocalDevHost(host: string) {
  const h = (host || '').toLowerCase().split(':')[0];
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '[::1]' ||
    h.endsWith('.localhost') ||
    /^192\.168\./.test(h) ||
    /^10\./.test(h)
  );
}

/** Unauthenticated `/` — marketing in cloud SaaS; login for local/on-prem. */
function redirectRootUnauthenticated(request: NextRequest) {
  const host = request.headers.get('host') || '';
  if (!CONFIGURED_MARKETING_URL || isLocalDevHost(host)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  return NextResponse.redirect(CONFIGURED_MARKETING_URL);
}

function backendBase(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://bisonstechserpbackend-production.up.railway.app'
  )
    .trim()
    .replace(/\/+$/, '');
}

function redirectToAppLogin(request: NextRequest) {
  const url = request.nextUrl.clone();
  const nextPath = request.nextUrl.pathname + request.nextUrl.search;
  url.pathname = '/login';
  url.search = '';
  if (nextPath && nextPath !== '/login' && nextPath !== '/') {
    url.searchParams.set('next', nextPath);
  }
  return NextResponse.redirect(url);
}

function isLoggingOut(request: NextRequest) {
  return (
    request.nextUrl.searchParams.get('logout') === '1' ||
    request.cookies.get(LOGOUT_FLAG_COOKIE)?.value === '1'
  );
}

function allowLoginAndStripCookies(request: NextRequest) {
  const host = request.headers.get('host') || '';
  const response = NextResponse.next();
  applyClearedAuthCookies(response, host, [
    { name: LOGOUT_FLAG_COOKIE, httpOnly: false },
  ]);
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return response;
}

function redirectToLoginAndStripCookies(request: NextRequest) {
  const host = request.headers.get('host') || '';
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = 'logout=1';
  const response = NextResponse.redirect(url);
  applyClearedAuthCookies(response, host);
  return response;
}

function withTenantCookies(
  response: NextResponse,
  requestHost: string,
  company: { id: string; slug: string }
) {
  const domain = cookieDomain(requestHost);
  const base = {
    path: '/',
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 31536000,
    ...(domain ? { domain } : {}),
  };
  response.cookies.set('active_company_id', company.id, base);
  response.cookies.set('active_company_slug', company.slug, {
    ...base,
    httpOnly: false,
  });
  response.headers.set('x-tenant-slug', company.slug);
  response.headers.set('x-tenant-company-id', company.id);
  return response;
}

async function resolveTenantCompany(slug: string): Promise<{
  id: string;
  slug: string;
  name?: string;
} | null> {
  try {
    const res = await fetch(
      `${backendBase()}/api/companies/resolve-slug/${encodeURIComponent(slug)}`,
      {
        headers: { Accept: 'application/json' },
        next: { revalidate: 60 },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (!json?.success || !json?.data?.id) return null;
    return {
      id: String(json.data.id),
      slug: String(json.data.slug || slug),
      name: json.data.name,
    };
  } catch {
    return null;
  }
}

export async function proxy(request: NextRequest) {
  const token = request.cookies.get('auth_token')?.value;
  const { pathname } = request.nextUrl;
  const host = request.headers.get('host') || '';
  const tenantSlug = extractTenantSlugFromHost(host);

  const publicRoutes = [
    '/login',
    '/login-otp',
    '/book',
    '/register',
    '/enter',
    '/forgot-password',
    '/reset-password',
  ];
  const subscriptionRoutes = ['/plans'];
  const isPublicRoute = publicRoutes.some((route) => pathname.startsWith(route));
  const isSubscriptionRoute = subscriptionRoutes.some((route) =>
    pathname.startsWith(route)
  );

  if (pathname.startsWith('/api')) {
    return NextResponse.next();
  }

  // Desktop installer files in public/downloads — no login required
  if (pathname.startsWith('/downloads/')) {
    return NextResponse.next();
  }

  // Unknown tenant subdomain → send to app login
  let tenantCompany: { id: string; slug: string; name?: string } | null = null;
  if (tenantSlug) {
    tenantCompany = await resolveTenantCompany(tenantSlug);
    if (!tenantCompany) {
      const root = tenantRootDomain();
      const appUrl = new URL(`https://app.${root}/login`);
      appUrl.searchParams.set('error', 'unknown_company');
      appUrl.searchParams.set('slug', tenantSlug);
      return NextResponse.redirect(appUrl);
    }
  }

  // Logout in progress: never bounce /login → /dashboard, and expire leftover
  // httpOnly auth cookies on this response so the reload loop cannot continue.
  if (isLoggingOut(request)) {
    if (isPublicRoute && pathname !== '/' && pathname !== '/enter') {
      return allowLoginAndStripCookies(request);
    }
    return redirectToLoginAndStripCookies(request);
  }

  // Cloud SaaS: no session on `/` → marketing site.
  // Local/on-prem (empty MARKETING_URL or localhost): `/` → login.
  if (pathname === '/') {
    if (!token) {
      return redirectRootUnauthenticated(request);
    }
    const access = request.cookies.get('subscription_access')?.value;
    if (access === '0') {
      const res = NextResponse.redirect(new URL('/plans', request.url));
      if (tenantCompany) withTenantCookies(res, host, tenantCompany);
      return res;
    }
    const tier = request.cookies.get('product_tier')?.value;
    const res = NextResponse.redirect(
      new URL(tier === 'pos' ? '/pos' : '/dashboard', request.url)
    );
    if (tenantCompany) withTenantCookies(res, host, tenantCompany);
    return res;
  }

  if (pathname === '/enter') {
    if (!token) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    const access = request.cookies.get('subscription_access')?.value;
    if (access === '0') {
      const res = NextResponse.redirect(new URL('/plans', request.url));
      if (tenantCompany) withTenantCookies(res, host, tenantCompany);
      return res;
    }
    const tier = request.cookies.get('product_tier')?.value;
    const res = NextResponse.redirect(
      new URL(tier === 'pos' ? '/pos' : '/dashboard', request.url)
    );
    if (tenantCompany) withTenantCookies(res, host, tenantCompany);
    return res;
  }

  if (!token && !isPublicRoute) {
    return redirectToAppLogin(request);
  }

  if (token && (pathname === '/login' || pathname === '/login-otp' || pathname === '/register')) {
    const access = request.cookies.get('subscription_access')?.value;
    if (access === '0') {
      const res = NextResponse.redirect(new URL('/plans', request.url));
      if (tenantCompany) withTenantCookies(res, host, tenantCompany);
      return res;
    }
    const tier = request.cookies.get('product_tier')?.value;
    const res = NextResponse.redirect(
      new URL(tier === 'pos' ? '/pos' : '/dashboard', request.url)
    );
    if (tenantCompany) withTenantCookies(res, host, tenantCompany);
    return res;
  }

  if (token && !isPublicRoute && !isSubscriptionRoute) {
    const access = request.cookies.get('subscription_access')?.value;
    if (access === '0') {
      const res = NextResponse.redirect(new URL('/plans', request.url));
      if (tenantCompany) withTenantCookies(res, host, tenantCompany);
      return res;
    }
  }

  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  response.headers.set('Pragma', 'no-cache');
  if (tenantCompany) withTenantCookies(response, host, tenantCompany);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|downloads/|.*\\.png|.*\\.jpg|.*\\.svg|.*\\.ico|.*\\.webp|.*\\.woff2?).*)',
  ],
};

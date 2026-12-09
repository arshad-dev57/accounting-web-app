import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function backendBase() {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:5000'
  )
    .trim()
    .replace(/\/+$/, '');
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> | { id: string } }
) {
  const params = await Promise.resolve(context.params);
  const id = params?.id;
  if (!id) {
    return NextResponse.json({ success: false, message: 'Missing backup id' }, { status: 400 });
  }

  const headerAuth = request.headers.get('authorization') || '';
  const cookieToken = request.cookies.get('auth_token')?.value?.trim();
  const auth = headerAuth || (cookieToken ? `Bearer ${cookieToken}` : '');
  if (!auth) {
    return NextResponse.json({ success: false, message: 'Not authenticated' }, { status: 401 });
  }

  const companyId =
    request.headers.get('x-company-id') ||
    request.cookies.get('bisonstechs_active_company_id')?.value ||
    '';

  const upstream = await fetch(`${backendBase()}/api/backups/${id}/download`, {
    headers: {
      Authorization: auth,
      ...(companyId && companyId !== '__all__' ? { 'X-Company-Id': companyId } : {}),
    },
    cache: 'no-store',
  });

  if (!upstream.ok) {
    const json = await upstream.json().catch(() => ({
      success: false,
      message: `Download failed (${upstream.status})`,
    }));
    return NextResponse.json(json, { status: upstream.status });
  }

  const headers = new Headers();
  headers.set(
    'Content-Type',
    upstream.headers.get('content-type') || 'application/zip'
  );
  const disposition = upstream.headers.get('content-disposition');
  if (disposition) headers.set('Content-Disposition', disposition);
  const length = upstream.headers.get('content-length');
  if (length) headers.set('Content-Length', length);
  headers.set('Cache-Control', 'no-store');

  return new Response(upstream.body, { status: 200, headers });
}

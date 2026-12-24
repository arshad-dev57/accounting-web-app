import { NextRequest, NextResponse } from 'next/server';
import { backendProxyHeaders } from '@/lib/company-api-headers';

const API_BASE_URL = (process.env.API_URL || 'http://localhost:5000').trim().replace(/\/+$/, '');

export const dynamic = 'force-dynamic';

async function proxy(request: NextRequest, method: 'GET' | 'PUT') {
  try {
    const { token, headers } = backendProxyHeaders(request);
    if (!token) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }
    const body = method === 'PUT' ? await request.json().catch(() => ({})) : undefined;
    const response = await fetch(`${API_BASE_URL}/api/warehouse/inventory/settings`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const data = await response.json().catch(() => ({
      success: false,
      message: 'Invalid response from inventory settings',
    }));
    return NextResponse.json(data, { status: response.status });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error?.message || 'Failed to reach inventory settings' },
      { status: 502 }
    );
  }
}

export async function GET(request: NextRequest) {
  return proxy(request, 'GET');
}

export async function PUT(request: NextRequest) {
  return proxy(request, 'PUT');
}

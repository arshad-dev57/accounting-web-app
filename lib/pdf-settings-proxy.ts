import { NextRequest, NextResponse } from 'next/server';

const API_BASE_URL = process.env.API_URL || 'https://account-backend-five.vercel.app';

function getToken(request: NextRequest) {
  return (
    request.cookies.get('auth_token')?.value ||
    request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ||
    ''
  );
}

export async function getPdfSettings(request: NextRequest, purchase = false) {
  try {
    const token = getToken(request);
    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required' },
        { status: 401 }
      );
    }

    const response = await fetch(`${API_BASE_URL}/api/pdf-report-settings${purchase ? '/purchase' : ''}`, {
      method: 'GET',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('GET /api/pdf-report-settings error:', error);
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function putPdfSettings(request: NextRequest, purchase = false) {
  try {
    const token = getToken(request);
    if (!token) {
      return NextResponse.json(
        { success: false, message: 'Authentication required' },
        { status: 401 }
      );
    }

    const contentType = request.headers.get('content-type') || '';
    let body: BodyInit;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };

    if (contentType.includes('multipart/form-data')) {
      // Forward multipart as-is (logo / signature uploads)
      body = await request.formData();
    } else {
      const json = await request.json();
      const form = new FormData();
      Object.entries(json || {}).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        form.append(key, String(value));
      });
      body = form;
    }

    const response = await fetch(`${API_BASE_URL}/api/pdf-report-settings${purchase ? '/purchase' : ''}`, {
      method: 'PUT',
      headers,
      body,
    });

    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status });
  } catch (error) {
    console.error('PUT /api/pdf-report-settings error:', error);
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Server error' },
      { status: 500 }
    );
  }
}

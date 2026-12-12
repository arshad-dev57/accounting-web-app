import type { NextRequest } from 'next/server';
import { getPdfSettings, putPdfSettings } from '../../../../lib/pdf-settings-proxy';

export function GET(request: NextRequest) {
  return getPdfSettings(request, 'purchase');
}

export function PUT(request: NextRequest) {
  return putPdfSettings(request, 'purchase');
}

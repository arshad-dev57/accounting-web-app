import type { NextRequest } from 'next/server';
import { getPdfSettings, putPdfSettings } from '../../../lib/pdf-settings-proxy';

export function GET(request: NextRequest) {
  return getPdfSettings(request, false);
}

export function PUT(request: NextRequest) {
  return putPdfSettings(request, false);
}

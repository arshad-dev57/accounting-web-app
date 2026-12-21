import { NextResponse } from 'next/server';
import { fetchLatestDesktopRelease } from '../../../../lib/desktop-release';

export const dynamic = 'force-dynamic';

/**
 * GET /api/download/pos-release
 * Latest GitHub Release metadata for the POS desktop app.
 */
export async function GET() {
  try {
    const release = await fetchLatestDesktopRelease();
    if (!release) {
      return NextResponse.json(
        { success: false, message: 'No POS desktop release found' },
        { status: 404 }
      );
    }
    return NextResponse.json({
      success: true,
      version: release.version,
      tag: release.tag,
      mac: release.mac,
      macIntel: release.macIntel,
      win: release.win,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to load POS desktop release';
    console.error('[pos-release]', message);
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

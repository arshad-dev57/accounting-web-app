import { NextRequest, NextResponse } from 'next/server';
import {
  fetchLatestDesktopRelease,
  parseDesktopPlatform,
  urlForPlatform,
} from '../../../../lib/desktop-release';

export const dynamic = 'force-dynamic';

/**
 * GET /api/download/pos?platform=mac|macIntel|win
 * Redirects to the matching installer on the latest GitHub Release.
 */
export async function GET(req: NextRequest) {
  try {
    const platform = parseDesktopPlatform(req.nextUrl.searchParams.get('platform'));
    const release = await fetchLatestDesktopRelease();
    const url = release ? urlForPlatform(release, platform) : null;
    if (!url) {
      return NextResponse.json(
        { error: 'POS desktop installer is not published for this platform yet.' },
        { status: 404 }
      );
    }
    return NextResponse.redirect(url, 302);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to resolve POS download';
    console.error('[pos-download]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

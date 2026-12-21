/**
 * Server-side lookup of the latest Bisonstechs POS desktop GitHub Release.
 * ERP POS download buttons use this so a new accounting-desktop push appears
 * without pinning Vercel URLs to a version.
 */

export type DesktopReleasePlatform = 'mac' | 'macIntel' | 'win';

export type LatestDesktopRelease = {
  version: string;
  tag: string;
  mac: string | null;
  macIntel: string | null;
  win: string | null;
};

const DEFAULT_REPO = 'arshad-dev57/accounting-desktop';
const CACHE_MS = 60_000;

type CacheEntry = { at: number; data: LatestDesktopRelease };

let cache: CacheEntry | null = null;

function trimEnv(v?: string): string | null {
  const s = String(v || '').trim();
  return s || null;
}

export function getPosDesktopGithubRepo(): string {
  return (
    trimEnv(process.env.POS_DESKTOP_GITHUB_REPO) ||
    trimEnv(process.env.NEXT_PUBLIC_POS_DESKTOP_GITHUB_REPO) ||
    DEFAULT_REPO
  );
}

function githubHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'bisonstechs-erp-pos-download',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = trimEnv(process.env.GITHUB_TOKEN) || trimEnv(process.env.POS_DESKTOP_GITHUB_TOKEN);
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

type GithubAsset = {
  name?: string;
  browser_download_url?: string;
};

function pickAsset(assets: GithubAsset[], match: (name: string) => boolean): string | null {
  const hit = assets.find((a) => a.name && match(a.name) && a.browser_download_url);
  return hit?.browser_download_url || null;
}

function fromAssets(tag: string, assets: GithubAsset[]): LatestDesktopRelease {
  const version = tag.replace(/^v/i, '');
  return {
    version,
    tag: tag.startsWith('v') ? tag : `v${tag}`,
    mac:
      pickAsset(assets, (n) => n === 'Bisonstechs-POS-mac-arm64.dmg') ||
      pickAsset(assets, (n) => n.endsWith('-mac-arm64.dmg')),
    macIntel:
      pickAsset(assets, (n) => n === 'Bisonstechs-POS-mac-x64.dmg') ||
      pickAsset(assets, (n) => n.endsWith('-mac-x64.dmg')),
    win:
      pickAsset(assets, (n) => n === 'Bisonstechs-POS-win-x64.exe') ||
      pickAsset(assets, (n) => n.endsWith('-win-x64.exe')),
  };
}

export async function fetchLatestDesktopRelease(): Promise<LatestDesktopRelease | null> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;

  const repo = getPosDesktopGithubRepo();
  const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
    headers: githubHeaders(),
    cache: 'no-store',
  });

  if (!res.ok) {
    console.error('[desktop-release] GitHub latest failed', res.status, await res.text().catch(() => ''));
    return cache?.data || null;
  }

  const json = (await res.json()) as {
    tag_name?: string;
    assets?: GithubAsset[];
  };
  const tag = String(json.tag_name || '').trim();
  if (!tag) return cache?.data || null;

  const data = fromAssets(tag, Array.isArray(json.assets) ? json.assets : []);
  cache = { at: Date.now(), data };
  return data;
}

export function urlForPlatform(
  release: LatestDesktopRelease,
  platform: DesktopReleasePlatform
): string | null {
  if (platform === 'win') return release.win;
  if (platform === 'macIntel') return release.macIntel;
  return release.mac;
}

export function parseDesktopPlatform(raw: string | null): DesktopReleasePlatform {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'win' || v === 'windows') return 'win';
  if (v === 'macintel' || v === 'intel' || v === 'mac-x64' || v === 'x64') return 'macIntel';
  return 'mac';
}

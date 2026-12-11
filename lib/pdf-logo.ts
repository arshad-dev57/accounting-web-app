/**
 * Fit logos into PDF boxes without stretching — keep natural aspect ratio.
 */
import type jsPDF from 'jspdf';

export type PdfLogoFit = {
  w: number;
  h: number;
  format: 'PNG' | 'JPEG' | 'WEBP';
};

function detectFormat(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  const head = dataUrl.slice(0, 40).toLowerCase();
  if (head.includes('image/jpeg') || head.includes('image/jpg')) return 'JPEG';
  if (head.includes('image/webp')) return 'WEBP';
  return 'PNG';
}

/** Read natural pixel size from a data URL / http(s) image src. */
export function getImageNaturalSize(
  src: string
): Promise<{ width: number; height: number } | null> {
  if (!src || typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      if (width > 0 && height > 0) resolve({ width, height });
      else resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Compute draw size that fits inside maxW×maxH while preserving aspect ratio.
 * Never stretches — letterboxes inside the max box.
 */
export function fitLogoBox(
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  if (!(naturalW > 0) || !(naturalH > 0)) {
    return { w: maxW, h: maxH };
  }
  const scale = Math.min(maxW / naturalW, maxH / naturalH);
  return {
    w: Math.max(1, Math.round(naturalW * scale * 100) / 100),
    h: Math.max(1, Math.round(naturalH * scale * 100) / 100),
  };
}

export async function resolveLogoFit(
  dataUrl: string,
  maxW: number,
  maxH: number
): Promise<PdfLogoFit> {
  const format = detectFormat(dataUrl);
  const natural = await getImageNaturalSize(dataUrl);
  if (!natural) {
    // Unknown size — use a square-ish box but prefer maxH for wide logos feel
    return { w: Math.min(maxW, maxH), h: Math.min(maxW, maxH), format };
  }
  const { w, h } = fitLogoBox(natural.width, natural.height, maxW, maxH);
  return { w, h, format };
}

/**
 * Draw logo fitted into maxW×maxH at (x,y). Returns drawn {w,h} (0 if failed).
 * `align` shifts x when fitting a narrower logo inside maxW.
 */
export async function drawFittedLogo(
  doc: jsPDF,
  dataUrl: string,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  align: 'left' | 'center' | 'right' = 'left'
): Promise<{ w: number; h: number }> {
  if (!dataUrl) return { w: 0, h: 0 };
  const fit = await resolveLogoFit(dataUrl, maxW, maxH);
  let drawX = x;
  if (align === 'center') drawX = x + (maxW - fit.w) / 2;
  if (align === 'right') drawX = x + (maxW - fit.w);
  // Also center vertically inside the max box so letterheads look balanced
  const drawY = y + (maxH - fit.h) / 2;

  const tryFormats: Array<'PNG' | 'JPEG' | 'WEBP'> = [
    fit.format,
    'PNG',
    'JPEG',
    'WEBP',
  ];
  const seen = new Set<string>();
  for (const fmt of tryFormats) {
    if (seen.has(fmt)) continue;
    seen.add(fmt);
    try {
      doc.addImage(dataUrl, fmt, drawX, drawY, fit.w, fit.h);
      return { w: fit.w, h: fit.h };
    } catch {
      /* try next */
    }
  }
  return { w: 0, h: 0 };
}

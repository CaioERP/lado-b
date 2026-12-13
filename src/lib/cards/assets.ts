import 'server-only';

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const CARD_COLORS = {
  vinil: '#0F0F0E',
  capa: '#1A1A18',
  papel: '#F2F0EA',
  encarte: '#A3A097',
  agulha: '#D7F75B',
  contraponto: '#B9A6FF',
  atrito: '#FF8A65',
  linha: '#2A2A26',
} as const;

export interface CardFontConfig {
  name: string;
  data: Buffer;
  weight: 400 | 600 | 800;
  style: 'normal';
}

let cachedFontsPromise: Promise<CardFontConfig[]> | null = null;

/**
 * Loads vendored Archivo TTF fonts once at module scope for next/og ImageResponse.
 * License: SIL Open Font License 1.1 (src/assets/fonts/archivo/OFL.txt).
 */
export function getCardFonts(): Promise<CardFontConfig[]> {
  if (!cachedFontsPromise) {
    const fontsDir = join(process.cwd(), 'src', 'assets', 'fonts', 'archivo');
    cachedFontsPromise = Promise.all([
      readFile(join(fontsDir, 'Archivo-Regular.ttf')),
      readFile(join(fontsDir, 'Archivo-SemiBold.ttf')),
      readFile(join(fontsDir, 'Archivo_Condensed-ExtraBold.ttf')),
    ]).then(([regular, semiBold, condensedExtraBold]) => [
      { name: 'Archivo', data: regular, weight: 400, style: 'normal' },
      { name: 'Archivo', data: semiBold, weight: 600, style: 'normal' },
      { name: 'Archivo Condensed', data: condensedExtraBold, weight: 800, style: 'normal' },
    ]);
  }
  return cachedFontsPromise;
}

const MAX_COVER_BYTES = 2 * 1024 * 1024;

/**
 * Fetches an external cover URL safely and encodes it as a base64 data URI for Satori.
 * Returns null on missing URL, non-HTTPS URL, non-image content, or network timeout.
 */
export async function fetchCoverDataUri(url: string | null): Promise<string | null> {
  if (!url) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:') {
    return null;
  }

  try {
    const response = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(4_000),
    });

    if (!response.ok) {
      return null;
    }

    const contentType = (response.headers.get('content-type') ?? '').split(';')[0]?.trim() ?? '';
    if (!contentType.startsWith('image/')) {
      return null;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_COVER_BYTES) {
      return null;
    }

    return `data:${contentType};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}

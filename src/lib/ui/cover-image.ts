const COVER_WIDTHS = [120, 160, 250, 400, 600, 1000] as const;

const DEEZER_PATH_PATTERN = /^(.*\/)(\d+)x(\d+)((?:-[^/]+)?\.[a-z0-9]+)$/i;

function isDeezerImageHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'dzcdn.net' || lower.endsWith('.dzcdn.net');
}

/**
 * Builds a responsive `srcSet` string for Deezer CDN square cover/artist URLs,
 * capped at the original image width so smaller originals are never upscaled.
 * Returns `undefined` for non-Deezer, non-HTTPS, or non-square/non-sized URLs.
 */
export function coverSrcSet(url: string): string | undefined {
  const trimmed = url.trim();
  if (!trimmed) {
    return undefined;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== 'https:' || !isDeezerImageHost(parsed.hostname)) {
    return undefined;
  }

  const match = DEEZER_PATH_PATTERN.exec(parsed.pathname);
  if (!match) {
    return undefined;
  }

  const [, prefix, widthRaw, heightRaw, suffix] = match;
  const originalWidth = Number.parseInt(widthRaw!, 10);
  const originalHeight = Number.parseInt(heightRaw!, 10);
  if (
    !Number.isSafeInteger(originalWidth) ||
    originalWidth <= 0 ||
    originalWidth !== originalHeight
  ) {
    return undefined;
  }

  const widths: number[] = COVER_WIDTHS.filter((w) => w < originalWidth);
  widths.push(originalWidth);

  if (widths.length <= 1) {
    return undefined;
  }

  const suffixWithQuery = `${suffix}${parsed.search}${parsed.hash}`;
  return widths
    .map((w) => `${parsed.origin}${prefix}${w}x${w}${suffixWithQuery} ${w}w`)
    .join(', ');
}

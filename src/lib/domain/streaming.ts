export interface StreamingLinks {
  deezer: string;
  spotify: string;
  youtubeMusic: string;
}

export interface StreamingLinkInput {
  title: string;
  artist: string;
  deezerUrl?: string | null;
}

function isSafeDeezerUrl(rawUrl: string | null | undefined): rawUrl is string {
  if (!rawUrl) {
    return false;
  }

  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    return host === 'deezer.com' || host === 'www.deezer.com' || host.endsWith('.deezer.com');
  } catch {
    return false;
  }
}

/**
 * Builds external streaming links for an album:
 * - Deezer: direct album URL from Deezer API (fallback to search URL)
 * - Spotify: search URL from artist + title
 * - YouTube Music: search URL from artist + title
 */
export function buildStreamingLinks({
  title,
  artist,
  deezerUrl,
}: StreamingLinkInput): StreamingLinks {
  const queryText = `${artist.trim()} ${title.trim()}`.replace(/\s+/g, ' ').trim();
  const encodedPathQuery = encodeURIComponent(queryText);

  const deezer = isSafeDeezerUrl(deezerUrl)
    ? deezerUrl.trim()
    : `https://www.deezer.com/search/${encodedPathQuery}`;

  return {
    deezer,
    spotify: `https://open.spotify.com/search/${encodedPathQuery}`,
    youtubeMusic: `https://music.youtube.com/search?q=${encodedPathQuery}`,
  };
}

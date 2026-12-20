import { NextResponse, type NextRequest } from 'next/server';
import { searchDeezerAlbums } from '@/lib/catalog/deezer';
import { resolveAlbumYear } from '@/lib/domain/album';
import {
  mergeMentionAlbumSuggestions,
  type MentionAlbumSuggestion,
} from '@/lib/domain/mentions';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

const MAX_RESULTS = 10;

function normalizeAlbumQuery(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 80).trim();
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json({ albums: [] }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const query = normalizeAlbumQuery(request.nextUrl.searchParams.get('q') ?? '');

  if (!query) {
    // Show viewer's recently reviewed albums first, then recent catalog albums.
    const [reviewedRes, recentRes] = await Promise.all([
      supabase
        .from('reviews')
        .select(
          'album:albums!reviews_album_id_fkey(id, deezer_id, title, artist, year, original_year, cover_url)',
        )
        .eq('user_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(8),
      supabase
        .from('albums')
        .select('id, deezer_id, title, artist, year, original_year, cover_url')
        .order('created_at', { ascending: false })
        .limit(8),
    ]);

    const reviewedAlbums: MentionAlbumSuggestion[] = [];
    for (const row of reviewedRes.data ?? []) {
      if (!row.album) {
        continue;
      }
      reviewedAlbums.push({
        albumId: row.album.id,
        deezerId: row.album.deezer_id,
        title: row.album.title,
        artist: row.album.artist,
        year: resolveAlbumYear(row.album),
        coverUrl: row.album.cover_url,
      });
    }

    const recentAlbums: MentionAlbumSuggestion[] = (recentRes.data ?? []).map((row) => ({
      albumId: row.id,
      deezerId: row.deezer_id,
      title: row.title,
      artist: row.artist,
      year: resolveAlbumYear(row),
      coverUrl: row.cover_url,
    }));

    return NextResponse.json(
      { albums: mergeMentionAlbumSuggestions(reviewedAlbums, recentAlbums, 8) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  }

  const escaped = escapeIlikePattern(query);
  const [titleMatchesRes, artistMatchesRes, deezerRes] = await Promise.all([
    supabase
      .from('albums')
      .select('id, deezer_id, title, artist, year, original_year, cover_url')
      .ilike('title', `%${escaped}%`)
      .limit(8),
    supabase
      .from('albums')
      .select('id, deezer_id, title, artist, year, original_year, cover_url')
      .ilike('artist', `%${escaped}%`)
      .limit(6),
    searchDeezerAlbums(query, 10),
  ]);

  const localByDeezerId = new Map<number, MentionAlbumSuggestion>();
  for (const row of [...(titleMatchesRes.data ?? []), ...(artistMatchesRes.data ?? [])]) {
    if (!localByDeezerId.has(row.deezer_id)) {
      localByDeezerId.set(row.deezer_id, {
        albumId: row.id,
        deezerId: row.deezer_id,
        title: row.title,
        artist: row.artist,
        year: resolveAlbumYear(row),
        coverUrl: row.cover_url,
      });
    }
  }

  const deezerItems = deezerRes.ok ? deezerRes.data : [];
  const missingDeezerIds = deezerItems
    .map((item) => item.deezerId)
    .filter((id) => !localByDeezerId.has(id));

  if (missingDeezerIds.length > 0) {
    const { data: importedRows } = await supabase
      .from('albums')
      .select('id, deezer_id, title, artist, year, original_year, cover_url')
      .in('deezer_id', missingDeezerIds);

    for (const row of importedRows ?? []) {
      localByDeezerId.set(row.deezer_id, {
        albumId: row.id,
        deezerId: row.deezer_id,
        title: row.title,
        artist: row.artist,
        year: resolveAlbumYear(row),
        coverUrl: row.cover_url,
      });
    }
  }

  const localSuggestions = Array.from(localByDeezerId.values());
  const deezerSuggestions: MentionAlbumSuggestion[] = deezerItems.map((item) => {
    const existingLocal = localByDeezerId.get(item.deezerId);
    if (existingLocal) {
      return existingLocal;
    }
    return {
      albumId: null,
      deezerId: item.deezerId,
      title: item.title,
      artist: item.artist,
      year: item.year,
      coverUrl: item.coverUrl,
    };
  });

  const albums = mergeMentionAlbumSuggestions(localSuggestions, deezerSuggestions, MAX_RESULTS);

  return NextResponse.json(
    { albums },
    {
      headers: {
        'Cache-Control': 'private, no-store',
      },
    },
  );
}

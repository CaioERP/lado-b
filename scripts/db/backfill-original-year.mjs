import process from 'node:process';
import { createClient } from '@supabase/supabase-js';
import { lookupMusicBrainzReleaseGroup } from '../../src/lib/catalog/musicbrainz-core.mjs';
import { loadLocalEnv, requireEnv } from './env.mjs';

loadLocalEnv();

const supabaseUrl = requireEnv('NEXT_PUBLIC_SUPABASE_URL');
const serviceRoleKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const MAX_RETRIES_PER_ALBUM = 5;

async function lookupWithRetry(artist, title) {
  for (let attempt = 1; attempt <= MAX_RETRIES_PER_ALBUM; attempt += 1) {
    const result = await lookupMusicBrainzReleaseGroup(artist, title);
    if (result.status !== 'error' || attempt === MAX_RETRIES_PER_ALBUM) {
      return result;
    }
    // MusicBrainz search servers intermittently return HTTP 503 (search-shed) under load.
    const backoffMs = Math.min(4000, 1200 * attempt);
    await new Promise((resolve) => setTimeout(resolve, backoffMs));
  }
  return { status: 'error' };
}

async function main() {
  const retryUnmatched = process.argv.includes('--retry-unmatched');
  let query = supabase
    .from('albums')
    .select('id, title, artist, year, original_year')
    .order('created_at', { ascending: true });

  query = retryUnmatched ? query.is('original_year', null) : query.is('musicbrainz_checked_at', null);

  const { data: albums, error } = await query;

  if (error) {
    console.error(`Failed to load unchecked albums: ${error.message}`);
    process.exit(1);
  }

  if (!albums || albums.length === 0) {
    console.log('No unchecked albums found (all albums already have musicbrainz_checked_at set).');
    return;
  }

  console.log(`Checking ${albums.length} album(s) against MusicBrainz (max 1 req/s)...`);

  let matchedCount = 0;
  let updatedYearCount = 0;
  let notFoundCount = 0;
  let errorCount = 0;
  /** @type {Array<{ title: string; artist: string; before: number | null; after: number }>} */
  const changedExamples = [];

  for (const album of albums) {
    const result = await lookupWithRetry(album.artist, album.title);

    if (result.status === 'error') {
      errorCount += 1;
      console.log(`  [error]     ${album.artist} — ${album.title} (left unchecked for retry)`);
      continue;
    }

    const checkedAt = new Date().toISOString();

    if (result.status === 'matched') {
      const { error: updateError } = await supabase
        .from('albums')
        .update({
          original_year: result.originalYear,
          musicbrainz_release_group_id: result.releaseGroupId,
          musicbrainz_checked_at: checkedAt,
        })
        .eq('id', album.id);

      if (updateError) {
        errorCount += 1;
        console.log(`  [db-error]  ${album.artist} — ${album.title}: ${updateError.message}`);
        continue;
      }

      matchedCount += 1;
      if (album.year !== result.originalYear) {
        updatedYearCount += 1;
        changedExamples.push({
          title: album.title,
          artist: album.artist,
          before: album.year,
          after: result.originalYear,
        });
        console.log(
          `  [updated]   ${album.artist} — ${album.title}: ${album.year ?? 'null'} -> ${result.originalYear}`,
        );
      } else {
        console.log(`  [confirmed] ${album.artist} — ${album.title}: ${result.originalYear}`);
      }
    } else {
      const { error: updateError } = await supabase
        .from('albums')
        .update({
          musicbrainz_checked_at: checkedAt,
        })
        .eq('id', album.id);

      if (updateError) {
        errorCount += 1;
        console.log(`  [db-error]  ${album.artist} — ${album.title}: ${updateError.message}`);
        continue;
      }

      notFoundCount += 1;
      console.log(
        `  [no-match]  ${album.artist} — ${album.title} (kept ${album.year ?? 'null'})`,
      );
    }
  }

  console.log('\nBackfill summary:');
  console.log(`  Processed:    ${albums.length}`);
  console.log(`  Matched:      ${matchedCount} (${updatedYearCount} year corrected)`);
  console.log(`  No match:     ${notFoundCount}`);
  console.log(`  Errors:       ${errorCount}`);

  if (changedExamples.length > 0) {
    console.log('\nCorrected release years:');
    for (const ex of changedExamples) {
      console.log(`  - ${ex.title} (${ex.artist}): ${ex.before ?? 'null'} -> ${ex.after}`);
    }
  }
}

main().catch((err) => {
  console.error('Backfill failed unexpectedly:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});

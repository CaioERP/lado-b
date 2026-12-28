import { describe, expect, it } from 'vitest';
import {
  getVisibleTracks,
  shouldAutoExpandTracklist,
  shouldTruncateTracklist,
  TRACKLIST_FULL_THRESHOLD,
  TRACKLIST_PREVIEW_COUNT,
} from './tracklist-preview';

function makeTracks(count: number) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `track-${idx + 1}`,
    title: `Track ${idx + 1}`,
  }));
}

describe('tracklist preview rules', () => {
  it('shows albums with up to 6 tracks in full without truncation', () => {
    expect(TRACKLIST_PREVIEW_COUNT).toBe(5);
    expect(TRACKLIST_FULL_THRESHOLD).toBe(6);

    for (let n = 0; n <= 6; n += 1) {
      const tracks = makeTracks(n);
      expect(shouldTruncateTracklist(n)).toBe(false);
      expect(getVisibleTracks(tracks, false)).toEqual({
        visible: tracks,
        hiddenCount: 0,
        isTruncated: false,
      });
    }
  });

  it('shows first 5 tracks for albums with 7+ tracks when collapsed', () => {
    const tracks = makeTracks(7);
    expect(shouldTruncateTracklist(7)).toBe(true);
    const collapsed = getVisibleTracks(tracks, false);
    expect(collapsed.visible).toEqual(tracks.slice(0, 5));
    expect(collapsed.hiddenCount).toBe(2);
    expect(collapsed.isTruncated).toBe(true);

    const expanded = getVisibleTracks(tracks, true);
    expect(expanded.visible).toEqual(tracks);
    expect(expanded.hiddenCount).toBe(0);
    expect(expanded.isTruncated).toBe(false);
  });

  it('auto-expands only when highlighted track is outside the first 5 on a truncated album', () => {
    const longAlbum = makeTracks(10);
    expect(shouldAutoExpandTracklist(longAlbum, null)).toBe(false);
    expect(shouldAutoExpandTracklist(longAlbum, 'track-1')).toBe(false);
    expect(shouldAutoExpandTracklist(longAlbum, 'track-5')).toBe(false);
    expect(shouldAutoExpandTracklist(longAlbum, 'track-6')).toBe(true);
    expect(shouldAutoExpandTracklist(longAlbum, 'track-10')).toBe(true);
    expect(shouldAutoExpandTracklist(longAlbum, 'unknown-id')).toBe(false);

    const shortAlbum = makeTracks(6);
    expect(shouldAutoExpandTracklist(shortAlbum, 'track-6')).toBe(false);
  });
});

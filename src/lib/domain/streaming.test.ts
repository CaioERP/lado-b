import { describe, expect, it } from 'vitest';
import { buildStreamingLinks } from './streaming';

describe('buildStreamingLinks', () => {
  it('uses direct Deezer album URL and builds Spotify + YouTube Music search URLs', () => {
    const links = buildStreamingLinks({
      artist: 'Milton Nascimento',
      title: 'Clube da Esquina',
      deezerUrl: 'https://www.deezer.com/album/104485932',
    });

    expect(links.deezer).toBe('https://www.deezer.com/album/104485932');
    expect(links.spotify).toBe(
      'https://open.spotify.com/search/Milton%20Nascimento%20Clube%20da%20Esquina',
    );
    expect(links.youtubeMusic).toBe(
      'https://music.youtube.com/search?q=Milton%20Nascimento%20Clube%20da%20Esquina',
    );
  });

  it('falls back to Deezer search URL when deezerUrl is missing or non-Deezer', () => {
    const missing = buildStreamingLinks({
      artist: 'Frank Ocean',
      title: 'Blonde',
      deezerUrl: null,
    });
    expect(missing.deezer).toBe('https://www.deezer.com/search/Frank%20Ocean%20Blonde');

    const unsafe = buildStreamingLinks({
      artist: 'Frank Ocean',
      title: 'Blonde',
      deezerUrl: 'javascript:alert(1)',
    });
    expect(unsafe.deezer).toBe('https://www.deezer.com/search/Frank%20Ocean%20Blonde');

    const wrongHost = buildStreamingLinks({
      artist: 'Frank Ocean',
      title: 'Blonde',
      deezerUrl: 'https://evil.example.com/album/1',
    });
    expect(wrongHost.deezer).toBe('https://www.deezer.com/search/Frank%20Ocean%20Blonde');
  });
});

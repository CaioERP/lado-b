import { describe, expect, it } from 'vitest';
import { buildLoginHref, isPublicProfilePath } from './public-routes';

describe('public-routes helpers', () => {
  it('matches only /u/[username] and its seguidores/seguindo subpaths', () => {
    expect(isPublicProfilePath('/u/nina')).toBe(true);
    expect(isPublicProfilePath('/u/nina/seguidores')).toBe(true);
    expect(isPublicProfilePath('/u/nina/seguindo')).toBe(true);
    expect(isPublicProfilePath('/u/ana.silva_99')).toBe(true);

    expect(isPublicProfilePath('/u')).toBe(false);
    expect(isPublicProfilePath('/u/')).toBe(false);
    expect(isPublicProfilePath('/u/nina/editar')).toBe(false);
    expect(isPublicProfilePath('/u/nina/seguidores/extra')).toBe(false);
    expect(isPublicProfilePath('/grupos')).toBe(false);
    expect(isPublicProfilePath('/fila')).toBe(false);
    expect(isPublicProfilePath('/')).toBe(false);
  });

  it('builds safe /login?next=... links and rejects open redirects', () => {
    expect(buildLoginHref('/u/nina')).toBe('/login?next=%2Fu%2Fnina');
    expect(buildLoginHref('/album/1234')).toBe('/login?next=%2Falbum%2F1234');
    expect(buildLoginHref('https://evil.example/phish')).toBe('/login?next=%2F');
    expect(buildLoginHref('/login')).toBe('/login?next=%2F');
  });
});

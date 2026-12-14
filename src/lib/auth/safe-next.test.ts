import { describe, expect, it } from 'vitest';
import { sanitizeNextPath } from './safe-next';

describe('sanitizeNextPath', () => {
  it('keeps safe relative paths with query strings, hash fragments, and invite links', () => {
    expect(sanitizeNextPath('/')).toBe('/');
    expect(sanitizeNextPath('/descobrir')).toBe('/descobrir');
    expect(sanitizeNextPath('/grupos/abc?tab=feed')).toBe('/grupos/abc?tab=feed');
    expect(sanitizeNextPath('/perfil/editar#senha')).toBe('/perfil/editar#senha');
    expect(sanitizeNextPath('/convite/abc123_-XYZ9876543210')).toBe(
      '/convite/abc123_-XYZ9876543210',
    );
  });

  it('rejects external, protocol-relative, backslash, control-char, and auth-loop paths', () => {
    expect(sanitizeNextPath(null)).toBe('/');
    expect(sanitizeNextPath(undefined)).toBe('/');
    expect(sanitizeNextPath('')).toBe('/');
    expect(sanitizeNextPath('https://evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example')).toBe('/');
    expect(sanitizeNextPath('/foo\nbar')).toBe('/');
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/');
    expect(sanitizeNextPath('/login?next=/')).toBe('/');
    expect(sanitizeNextPath('/bem-vindo')).toBe('/');
    expect(sanitizeNextPath('/auth/callback?code=123')).toBe('/');
    expect(sanitizeNextPath('/auth/signout')).toBe('/');
  });
});

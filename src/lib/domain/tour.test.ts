import { describe, expect, it } from 'vitest';
import {
  buildTourRedirectPath,
  clampTourStep,
  formatTourStepAriaLabel,
  formatTourStepIndicator,
  getNextTourStep,
  getPreviousTourStep,
  getTourStep,
  isFirstTourStep,
  isLastTourStep,
  isTourPath,
  sanitizeTourNextPath,
  TOUR_PATH,
  TOUR_STEPS,
} from './tour';

describe('sanitizeTourNextPath', () => {
  it('preserves safe app and invite destinations', () => {
    expect(sanitizeTourNextPath('/')).toBe('/');
    expect(sanitizeTourNextPath('/fila')).toBe('/fila');
    expect(sanitizeTourNextPath('/descobrir?nivel=lado-b')).toBe('/descobrir?nivel=lado-b');
    expect(sanitizeTourNextPath('/convite/abc123_-XYZ')).toBe('/convite/abc123_-XYZ');
    expect(sanitizeTourNextPath('/grupos/123#rodada')).toBe('/grupos/123#rodada');
  });

  it('defaults empty or unsafe inputs to /', () => {
    expect(sanitizeTourNextPath(null)).toBe('/');
    expect(sanitizeTourNextPath(undefined)).toBe('/');
    expect(sanitizeTourNextPath('')).toBe('/');
    expect(sanitizeTourNextPath('https://evil.example/phish')).toBe('/');
    expect(sanitizeTourNextPath('//evil.example/phish')).toBe('/');
    expect(sanitizeTourNextPath('/\\evil.example')).toBe('/');
    expect(sanitizeTourNextPath('/login?next=/')).toBe('/');
    expect(sanitizeTourNextPath('/auth/callback?code=1')).toBe('/');
  });

  it('never redirects back to /como-funciona or /bem-vindo', () => {
    expect(sanitizeTourNextPath('/como-funciona')).toBe('/');
    expect(sanitizeTourNextPath('/como-funciona?next=/fila')).toBe('/');
    expect(sanitizeTourNextPath('/como-funciona/extra')).toBe('/');
    expect(sanitizeTourNextPath('/bem-vindo')).toBe('/');
    expect(sanitizeTourNextPath('/bem-vindo?next=/convite/abc')).toBe('/');
    expect(sanitizeTourNextPath('/bem-vindo/extra')).toBe('/');
  });
});

describe('isTourPath', () => {
  it('matches /como-funciona and subpaths without matching unrelated prefixes', () => {
    expect(isTourPath('/como-funciona')).toBe(true);
    expect(isTourPath('/como-funciona/passo')).toBe(true);
    expect(isTourPath('/como-funciona-outro')).toBe(false);
    expect(isTourPath('/')).toBe(false);
  });
});

describe('buildTourRedirectPath', () => {
  it('returns /como-funciona for default or disallowed next paths', () => {
    expect(buildTourRedirectPath(undefined)).toBe(TOUR_PATH);
    expect(buildTourRedirectPath('/')).toBe(TOUR_PATH);
    expect(buildTourRedirectPath('/como-funciona')).toBe(TOUR_PATH);
    expect(buildTourRedirectPath('/bem-vindo')).toBe(TOUR_PATH);
    expect(buildTourRedirectPath('https://evil.example')).toBe(TOUR_PATH);
  });

  it('encodes safe non-root next destinations such as invite links', () => {
    expect(buildTourRedirectPath('/fila')).toBe('/como-funciona?next=%2Ffila');
    expect(buildTourRedirectPath('/convite/abc123?ref=1')).toBe(
      '/como-funciona?next=%2Fconvite%2Fabc123%3Fref%3D1',
    );
  });
});

describe('tour step bounds and labels', () => {
  it('defines 4 steps in order', () => {
    expect(TOUR_STEPS).toHaveLength(4);
    expect(TOUR_STEPS.map((step) => step.id)).toEqual(['avaliar', 'grupos', 'as-cegas', 'match']);
  });

  it('clamps step indices within [0, totalSteps - 1]', () => {
    expect(clampTourStep(-5)).toBe(0);
    expect(clampTourStep(0)).toBe(0);
    expect(clampTourStep(2)).toBe(2);
    expect(clampTourStep(3)).toBe(3);
    expect(clampTourStep(10)).toBe(3);
    expect(clampTourStep(Number.NaN)).toBe(0);
    expect(clampTourStep(1.9)).toBe(1);
  });

  it('steps forward and backward without overflowing bounds', () => {
    expect(getPreviousTourStep(0)).toBe(0);
    expect(getPreviousTourStep(1)).toBe(0);
    expect(getPreviousTourStep(3)).toBe(2);
    expect(getNextTourStep(0)).toBe(1);
    expect(getNextTourStep(2)).toBe(3);
    expect(getNextTourStep(3)).toBe(3);
  });

  it('detects first and last steps and formats indicators', () => {
    expect(isFirstTourStep(0)).toBe(true);
    expect(isFirstTourStep(1)).toBe(false);
    expect(isLastTourStep(2)).toBe(false);
    expect(isLastTourStep(3)).toBe(true);

    expect(formatTourStepIndicator(0)).toBe('1 de 4');
    expect(formatTourStepIndicator(3)).toBe('4 de 4');
    expect(formatTourStepAriaLabel(0)).toBe('Passo 1 de 4');
    expect(formatTourStepAriaLabel(2)).toBe('Passo 3 de 4');
    expect(getTourStep(-1).id).toBe('avaliar');
    expect(getTourStep(99).id).toBe('match');
  });
});

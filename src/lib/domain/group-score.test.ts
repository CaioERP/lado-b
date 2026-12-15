import { describe, expect, it } from 'vitest';
import {
  computeGroupScore,
  formatGroupScoreAriaLabel,
  formatMissingForGroupScore,
  MIN_GROUP_SCORE_MEMBERS,
  toGroupScoreSummary,
} from './group-score';

describe('computeGroupScore', () => {
  it('computes arithmetic mean rounded half-up to 1 decimal when every current member has reviewed', () => {
    // Clube da Esquina in Domingo de Disco: [9.5, 10, 10, 5.5, 9.5, 9.5] => 54 / 6 = 9.0
    const members = ['nina', 'rafa', 'voce', 'bia', 'leo', 'theo'];
    const clube = computeGroupScore(members, [
      { userId: 'nina', score: 10 },
      { userId: 'rafa', score: 10 },
      { userId: 'voce', score: 9.5 },
      { userId: 'bia', score: 5.5 },
      { userId: 'leo', score: 9.5 },
      { userId: 'theo', score: 9.5 },
    ]);

    expect(clube.isComplete).toBe(true);
    expect(clube.score).toBe(9);
    expect(clube.exactMean).toBe(9);
    expect(clube.formatted).toBe('9.0');
    expect(clube.ratedCount).toBe(6);
    expect(clube.memberCount).toBe(6);
    expect(clube.missingCount).toBe(0);
    expect(clube.isControversial).toBe(false);

    // Blonde in Domingo de Disco: [8.5, 9, 9, 9.5, 5, 8] => 49 / 6 = 8.1666... => 8.2
    const blonde = computeGroupScore(members, [
      { userId: 'voce', score: 8.5 },
      { userId: 'nina', score: 9 },
      { userId: 'rafa', score: 9 },
      { userId: 'bia', score: 9.5 },
      { userId: 'leo', score: 5 },
      { userId: 'theo', score: 8 },
    ]);
    expect(blonde.isComplete).toBe(true);
    expect(blonde.score).toBe(8.2);
    expect(blonde.formatted).toBe('8.2');

    // BRAT in Domingo de Disco: [7, 7.5, 5.5, 9.5, 3.5, 5] => 38 / 6 = 6.333... => 6.3, controversial!
    const brat = computeGroupScore(members, [
      { userId: 'voce', score: 7 },
      { userId: 'nina', score: 7.5 },
      { userId: 'rafa', score: 5.5 },
      { userId: 'bia', score: 9.5 },
      { userId: 'leo', score: 3.5 },
      { userId: 'theo', score: 5 },
    ]);
    expect(brat.isComplete).toBe(true);
    expect(brat.score).toBe(6.3);
    expect(brat.formatted).toBe('6.3');
    expect(brat.stdDev).not.toBeNull();
    expect(brat.stdDev!).toBeGreaterThanOrEqual(1.8);
    expect(brat.isControversial).toBe(true);
  });

  it('formats 10 as "10" and 0 as "0.0"', () => {
    const perfect = computeGroupScore(
      ['a', 'b'],
      [
        { userId: 'a', score: 10 },
        { userId: 'b', score: 10 },
      ],
    );
    expect(perfect.score).toBe(10);
    expect(perfect.formatted).toBe('10');

    const zero = computeGroupScore(
      ['a', 'b'],
      [
        { userId: 'a', score: 0 },
        { userId: 'b', score: 0 },
      ],
    );
    expect(zero.score).toBe(0);
    expect(zero.formatted).toBe('0.0');
  });

  it('rounds half-up accurately without IEEE-754 float drift or double-rounding bugs', () => {
    // 4 members: [8.0, 8.5, 9.0, 9.5] => 35 / 4 = 8.75 => rounds half-up to 8.8
    const halfUp = computeGroupScore(
      ['u1', 'u2', 'u3', 'u4'],
      [
        { userId: 'u1', score: 8 },
        { userId: 'u2', score: 8.5 },
        { userId: 'u3', score: 9 },
        { userId: 'u4', score: 9.5 },
      ],
    );
    expect(halfUp.score).toBe(8.8);
    expect(halfUp.formatted).toBe('8.8');

    // 20 members summing to 23.0 => exact mean 1.15 (in float, 1.15 * 10 = 11.499999999999998) => must be 1.2
    const twentyMembers = Array.from({ length: 20 }, (_, i) => `m${i}`);
    const twentyReviews = twentyMembers.map((userId, i) => ({
      userId,
      score: i < 6 ? 1.5 : 1.0, // 6 * 1.5 + 14 * 1.0 = 9 + 14 = 23 => 23 / 20 = 1.15
    }));
    const floatEdge = computeGroupScore(twentyMembers, twentyReviews);
    expect(floatEdge.isComplete).toBe(true);
    expect(floatEdge.score).toBe(1.2);
    expect(floatEdge.formatted).toBe('1.2');

    // 11 members with sum 0.5 => exact mean 0.04545... => must round to 0.0 (not 0.1 via double rounding 0.05 -> 0.1)
    const elevenMembers = Array.from({ length: 11 }, (_, i) => `k${i}`);
    const elevenReviews = elevenMembers.map((userId, i) => ({
      userId,
      score: i === 0 ? 0.5 : 0,
    }));
    const noDoubleRound = computeGroupScore(elevenMembers, elevenReviews);
    expect(noDoubleRound.isComplete).toBe(true);
    expect(noDoubleRound.score).toBe(0);
    expect(noDoubleRound.formatted).toBe('0.0');
  });

  it('returns null when any current member has not reviewed', () => {
    const partial = computeGroupScore(
      ['nina', 'rafa', 'voce'],
      [
        { userId: 'nina', score: 9 },
        { userId: 'rafa', score: 8 },
      ],
    );

    expect(partial.isComplete).toBe(false);
    expect(partial.score).toBeNull();
    expect(partial.exactMean).toBeNull();
    expect(partial.formatted).toBeNull();
    expect(partial.ratedCount).toBe(2);
    expect(partial.memberCount).toBe(3);
    expect(partial.missingCount).toBe(1);
    expect(toGroupScoreSummary(partial)).toBeNull();
  });

  it('disappears when a new member joins without reviewing and reappears once they review', () => {
    const initial = computeGroupScore(
      ['a', 'b'],
      [
        { userId: 'a', score: 8 },
        { userId: 'b', score: 9 },
      ],
    );
    expect(initial.isComplete).toBe(true);
    expect(initial.score).toBe(8.5);

    const afterNewMemberJoins = computeGroupScore(
      ['a', 'b', 'c'],
      [
        { userId: 'a', score: 8 },
        { userId: 'b', score: 9 },
      ],
    );
    expect(afterNewMemberJoins.isComplete).toBe(false);
    expect(afterNewMemberJoins.score).toBeNull();
    expect(afterNewMemberJoins.missingCount).toBe(1);

    const afterNewMemberRates = computeGroupScore(
      ['a', 'b', 'c'],
      [
        { userId: 'a', score: 8 },
        { userId: 'b', score: 9 },
        { userId: 'c', score: 7.5 },
      ],
    );
    expect(afterNewMemberRates.isComplete).toBe(true);
    expect(afterNewMemberRates.score).toBe(8.2);
    expect(afterNewMemberRates.formatted).toBe('8.2');
  });

  it('ignores reviews from former/non-members and invalid or duplicate scores', () => {
    const res = computeGroupScore(
      ['a', 'b', 'a'], // duplicate member ID deduplicated
      [
        { userId: 'a', score: 8 },
        { userId: 'a', score: 2 }, // duplicate review ignored
        { userId: 'former', score: 1 }, // non-member ignored
        { userId: 'b', score: 9.3 }, // invalid step ignored
      ],
    );

    expect(res.memberCount).toBe(2);
    expect(res.ratedCount).toBe(1);
    expect(res.missingCount).toBe(1);
    expect(res.isComplete).toBe(false);
    expect(res.score).toBeNull();

    const valid = computeGroupScore(
      ['a', 'b'],
      [
        { userId: 'a', score: 8 },
        { userId: 'b', score: 9 },
        { userId: 'former', score: 0 }, // must NOT pull average down!
      ],
    );
    expect(valid.isComplete).toBe(true);
    expect(valid.score).toBe(8.5);
    expect(toGroupScoreSummary(valid)).toEqual({
      score: 8.5,
      exactMean: 8.5,
      formatted: '8.5',
      stdDev: 0.5,
      isControversial: false,
      ratedCount: 2,
      memberCount: 2,
    });
  });

  it('requires at least MIN_GROUP_SCORE_MEMBERS (2) members', () => {
    expect(MIN_GROUP_SCORE_MEMBERS).toBe(2);

    const empty = computeGroupScore([], []);
    expect(empty.isComplete).toBe(false);
    expect(empty.score).toBeNull();

    const solo = computeGroupScore(['only-me'], [{ userId: 'only-me', score: 9.5 }]);
    expect(solo.isComplete).toBe(false);
    expect(solo.score).toBeNull();
    expect(solo.ratedCount).toBe(1);
    expect(solo.memberCount).toBe(1);
    expect(solo.missingCount).toBe(0);
  });

  it('returns null when reviews are hidden by blind rules (empty visible list)', () => {
    const blind = computeGroupScore(['nina', 'rafa', 'voce', 'bia', 'leo', 'theo'], []);
    expect(blind.isComplete).toBe(false);
    expect(blind.score).toBeNull();
    expect(blind.ratedCount).toBe(0);
    expect(blind.missingCount).toBe(6);
  });
});

describe('group score formatting helpers', () => {
  it('builds accessible pt-BR aria labels', () => {
    expect(formatGroupScoreAriaLabel(8.2)).toBe('Nota do grupo 8.2 de 10');
    expect(formatGroupScoreAriaLabel(10)).toBe('Nota do grupo 10 de 10');
    expect(formatGroupScoreAriaLabel(9)).toBe('Nota do grupo 9.0 de 10');
  });

  it('formats optional missing-members hint cleanly', () => {
    expect(formatMissingForGroupScore(0, 6)).toBeNull();
    expect(formatMissingForGroupScore(0, 1)).toBeNull();
    expect(formatMissingForGroupScore(1, 1)).toBeNull();
    expect(formatMissingForGroupScore(1, 6)).toBe('Falta 1 membro para a nota do grupo');
    expect(formatMissingForGroupScore(2, 6)).toBe('Faltam 2 membros para a nota do grupo');
    expect(formatMissingForGroupScore(1, 6, 'en')).toBe('1 member left for group score');
    expect(formatMissingForGroupScore(2, 6, 'en')).toBe('2 members left for group score');
  });
});

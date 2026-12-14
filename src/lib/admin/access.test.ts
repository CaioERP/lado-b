import { describe, expect, it } from 'vitest';
import { isAdminUser, parseAdminUserIds } from './access';

const ALICE_ID = '11111111-1111-4111-8111-111111111111';
const BOB_ID = '22222222-2222-4222-8222-222222222222';
const CAROL_ID = '33333333-3333-4333-8333-333333333333';

describe('parseAdminUserIds', () => {
  it('returns an empty set for missing, null, or blank values', () => {
    expect(parseAdminUserIds(undefined).size).toBe(0);
    expect(parseAdminUserIds(null).size).toBe(0);
    expect(parseAdminUserIds('').size).toBe(0);
    expect(parseAdminUserIds('   ,  , ').size).toBe(0);
  });

  it('trims entries, normalizes case, and deduplicates valid UUIDs', () => {
    const parsed = parseAdminUserIds(`  ${ALICE_ID.toUpperCase()} , ${BOB_ID} , ${ALICE_ID} `);
    expect([...parsed]).toEqual([ALICE_ID, BOB_ID]);
  });

  it('ignores malformed UUIDs alongside valid ones', () => {
    const parsed = parseAdminUserIds(
      `not-a-uuid, ${ALICE_ID}, 12345, ${BOB_ID}-extra, ${CAROL_ID}`,
    );
    expect([...parsed]).toEqual([ALICE_ID, CAROL_ID]);
  });
});

describe('isAdminUser', () => {
  it('returns false when env value is empty or missing', () => {
    expect(isAdminUser(ALICE_ID, undefined)).toBe(false);
    expect(isAdminUser(ALICE_ID, '')).toBe(false);
    expect(isAdminUser(ALICE_ID, '   ')).toBe(false);
  });

  it('returns false for empty or invalid userId', () => {
    expect(isAdminUser(null, ALICE_ID)).toBe(false);
    expect(isAdminUser(undefined, ALICE_ID)).toBe(false);
    expect(isAdminUser('', ALICE_ID)).toBe(false);
    expect(isAdminUser('not-a-uuid', 'not-a-uuid')).toBe(false);
  });

  it('matches case-insensitively with surrounding whitespace', () => {
    const raw = ` ${ALICE_ID.toUpperCase()}, ${BOB_ID} `;
    expect(isAdminUser(ALICE_ID, raw)).toBe(true);
    expect(isAdminUser(ALICE_ID.toUpperCase(), raw)).toBe(true);
    expect(isAdminUser(`  ${BOB_ID} `, raw)).toBe(true);
    expect(isAdminUser(CAROL_ID, raw)).toBe(false);
  });
});

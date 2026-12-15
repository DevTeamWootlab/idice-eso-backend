import { generateReferralCode, normaliseReferralCode, REFERRAL_CODE_ALPHABET } from './referral-code';

describe('referral codes', () => {
  it('generates six characters from the unambiguous alphabet', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateReferralCode();
      expect(code).toHaveLength(6);
      expect([...code].every((c) => REFERRAL_CODE_ALPHABET.includes(c))).toBe(true);
    }
  });

  it('accepts codes in any case and with spaces around them', () => {
    expect(normaliseReferralCode(' 4K7Q9X ')).toBe('4k7q9x');
  });

  it('ignores anything that is not a code, so the application still goes through', () => {
    expect(normaliseReferralCode(undefined)).toBeNull();
    expect(normaliseReferralCode('')).toBeNull();
    expect(normaliseReferralCode('../../etc')).toBeNull();
    expect(normaliseReferralCode("x' OR 1=1")).toBeNull();
    expect(normaliseReferralCode(42)).toBeNull();
  });
});

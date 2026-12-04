import { graphemesLeft, lengthLeft, nearLimit } from '@/utils/graphemes';

describe('graphemesLeft', () => {
  it('counts graphemes, not code units, and ignores surrounding whitespace', () => {
    expect(graphemesLeft('  abc  ', 50)).toBe(47);
    expect(graphemesLeft('👨‍👩‍👧‍👦'.repeat(3), 50)).toBe(47);
    expect(graphemesLeft('a'.repeat(51), 50)).toBe(-1);
  });
});

describe('lengthLeft', () => {
  it('counts code points, as Mastodon does, without a grapheme limit', () => {
    expect(lengthLeft(false, '  abc  ', 40)).toBe(37);
    expect(lengthLeft(false, '👍'.repeat(3), 40)).toBe(37);
    expect(lengthLeft(false, '👨‍👩‍👧', 40)).toBe(35);
    expect(lengthLeft(true, '👨‍👩‍👧', 40)).toBe(39);
  });
});

describe('nearLimit', () => {
  it('shows the counter once a fifth of the limit remains', () => {
    expect(nearLimit(11, 50)).toBe(false);
    expect(nearLimit(10, 50)).toBe(true);
    expect(nearLimit(-3, 50)).toBe(true);
  });
});

import { MOTION } from '@rahasya/config';
import { cipherDoneAt, cipherFrame, MASK, playFactor, staggerDelay } from '../timing';

const fixed = () => 0; // always the first glyph, so frames are predictable
const GLYPH = MOTION.cipher.glyphs[0];

describe('play speed', () => {
  it('plays at full length the first three times, then quicker', () => {
    expect([0, 1, 2].map(playFactor)).toEqual([1, 1, 1]);
    expect(playFactor(3)).toBe(MOTION.quickFactor);
    expect(playFactor(10)).toBe(MOTION.quickFactor);
  });
});

describe('stagger', () => {
  it('starts each item one stagger step after the previous one', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(3)).toBe(3 * MOTION.entrance.staggerMs);
    expect(staggerDelay(2, 45)).toBe(90);
  });
});

describe('cipher text', () => {
  it('decrypts left to right: every letter scrambles, then locks one step apart', () => {
    const at = (ms: number) => cipherFrame('abc', ms, { stepMs: 45, mode: 'decrypt', random: fixed });
    expect(at(0)).toBe(`a${GLYPH}${GLYPH}`);
    expect(at(44)).toBe(`a${GLYPH}${GLYPH}`);
    expect(at(45)).toBe(`ab${GLYPH}`);
    expect(at(90)).toBe('abc');
    expect(at(5000)).toBe('abc');
  });

  it('waits before the first letter locks when asked to', () => {
    expect(cipherFrame('ab', 100, { stepMs: 45, startMs: 300, mode: 'decrypt', random: fixed })).toBe(`${GLYPH}${GLYPH}`);
    expect(cipherDoneAt(2, 45, 300)).toBe(345);
  });

  it('hides right to left: letters scramble back into dots one step apart', () => {
    const at = (ms: number) => cipherFrame('abc', ms, { stepMs: 28, mode: 'encrypt', random: fixed });
    expect(at(0)).toBe(`${GLYPH}${GLYPH}${MASK}`);
    expect(at(28)).toBe(`${GLYPH}${MASK}${MASK}`);
    expect(at(56)).toBe(MASK.repeat(3));
  });

  it('keeps spaces as spaces, so words keep their shape while scrambling', () => {
    expect(cipherFrame('a b', 0, { stepMs: 45, mode: 'decrypt', random: fixed })).toBe(`a ${GLYPH}`);
  });

  it('knows when the last letter has locked', () => {
    expect(cipherDoneAt(10, 45)).toBe(9 * 45);
    expect(cipherDoneAt(0, 45)).toBe(0);
  });
});

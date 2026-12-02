import { MOTION } from '@rahasya/config';

/** How a hidden secret is shown: one dot per character. */
export const MASK = '•';

/** Every animation plays at full length the first three times, then at MOTION.quickFactor of it. `plays` counts earlier plays. */
export const playFactor = (plays: number) => (plays < MOTION.quickAfterPlays ? 1 : MOTION.quickFactor);

/** When the item at `index` starts, in a list that enters one item after another. */
export const staggerDelay = (index: number, stepMs: number = MOTION.entrance.staggerMs) => index * stepMs;

type CipherOptions = {
  /** Time between one letter locking and the next. */
  stepMs: number;
  /** decrypt: scramble, then lock left to right into the text. encrypt: scramble, then turn into dots right to left. */
  mode: 'decrypt' | 'encrypt';
  /** Delay before the first letter locks. */
  startMs?: number;
  /** Source of randomness for the scrambled letters; tests pass a fixed one. */
  random?: () => number;
};

const glyph = (random: () => number) => MOTION.cipher.glyphs[Math.floor(random() * MOTION.cipher.glyphs.length)];

/** The text to show `elapsedMs` into a cipher animation: some letters locked, the rest scrambled. */
export function cipherFrame(text: string, elapsedMs: number, { stepMs, mode, startMs = 0, random = Math.random }: CipherOptions) {
  const chars = [...text];
  const locked = elapsedMs < startMs ? 0 : Math.floor((elapsedMs - startMs) / stepMs) + 1;
  return chars
    .map((char, i) => {
      if (mode === 'decrypt') return i < locked || char === ' ' ? char : glyph(random);
      return chars.length - 1 - i < locked ? MASK : char === ' ' ? ' ' : glyph(random);
    })
    .join('');
}

/** When the last letter of a `length`-letter cipher animation locks. */
export const cipherDoneAt = (length: number, stepMs: number, startMs = 0) => startMs + Math.max(0, length - 1) * stepMs;

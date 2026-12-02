import { MOTION } from '@rahasya/config';
import { useEffect, useState } from 'react';
import { Text, type TextProps } from 'react-native';
import { useReduced } from '../clock';
import { cipherDoneAt, cipherFrame, MASK } from '../timing';

type Props = Omit<TextProps, 'children'> & {
  text: string;
  /** decrypt: scramble, then lock left to right into the text. encrypt: scramble, then turn into dots right to left. */
  mode: 'decrypt' | 'encrypt';
  stepMs?: number;
  startMs?: number;
  /** Change it to play again. */
  playKey?: unknown;
  onDone?: () => void;
};

/**
 * Text that scrambles through cipher glyphs, then locks letter by letter: the brand's way of showing something
 * being decrypted (revealed) or encrypted (hidden). With reduced motion it shows the end result at once.
 */
export function CipherText({ text, mode, stepMs = MOTION.cipher.decryptStepMs, startMs = 0, playKey, onDone, ...textProps }: Props) {
  const reduced = useReduced();
  const end = mode === 'decrypt' ? text : MASK.repeat([...text].length);
  const [shown, setShown] = useState(reduced ? end : cipherFrame(text, 0, { stepMs, startMs, mode }));

  useEffect(() => {
    if (reduced) {
      setShown(end);
      onDone?.();
      return;
    }
    const doneAt = cipherDoneAt([...text].length, stepMs, startMs);
    const started = Date.now();
    const tick = setInterval(() => {
      const elapsed = Date.now() - started;
      if (elapsed > doneAt) {
        clearInterval(tick);
        setShown(end);
        onDone?.();
      } else {
        setShown(cipherFrame(text, elapsed, { stepMs, startMs, mode }));
      }
    }, MOTION.cipher.frameMs);
    return () => clearInterval(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onDone is a callback for this run only; restarting on its identity would loop.
  }, [text, mode, stepMs, startMs, playKey, reduced]);

  return <Text {...textProps}>{shown}</Text>;
}

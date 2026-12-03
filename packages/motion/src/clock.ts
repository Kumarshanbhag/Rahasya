import { MOTION } from '@rahasya/config';
import { useCallback, useState } from 'react';
import { Easing, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { playFactor } from './timing';

const curve = ([x1, y1, x2, y2]: readonly number[]) => Easing.bezierFn(x1!, y1!, x2!, y2!);

/** The spec's three curves, callable inside animation worklets. */
export const EASE = { out: curve(MOTION.easing.out), inOut: curve(MOTION.easing.inOut), spring: curve(MOTION.easing.spring), linear: Easing.linear };

/**
 * How far through one stretch of an animation the clock is: 0 before `from`, 1 after `to`, eased in between.
 * Runs on the animation thread.
 */
export function seg(t: number, from: number, to: number, ease?: (x: number) => number) {
  'worklet';
  if (t <= from) return 0;
  if (t >= to) return 1;
  // The default is chosen here, not as a default argument: values a worklet only uses in its arguments' defaults
  // aren't copied to the animation thread, so EASE would be missing there in a release build (the app crashed).
  return (ease ?? EASE.out)((t - from) / (to - from));
}

// Plays per animation in this app session; after MOTION.quickAfterPlays each one runs quicker.
const plays = new Map<string, number>();
let reducedOverride: boolean | null = null;

/** Forces reduced motion on or off (the motion test bench), or back to the system setting with null. */
export function setReducedMotionOverride(value: boolean | null) {
  reducedOverride = value;
}

/** Counts one more play of an animation and returns its speed factor (1, or quicker after the third play). */
export function takePlay(code: string) {
  const played = plays.get(code) ?? 0;
  plays.set(code, played + 1);
  return playFactor(played);
}

/** Forgets play counts (tests and the motion bench). */
export const resetPlays = () => plays.clear();

/** Whether to skip straight to each animation's final frame: the system's reduce-motion setting, unless overridden. */
export function useReduced() {
  const system = useReducedMotion();
  return reducedOverride ?? system;
}

/**
 * One animation's clock. `t` runs from 0 to the timeline's total in the reference milliseconds of the spec, so
 * every part reads its moment from the same clock. The quick version and reduced motion change how fast the
 * clock runs, never the timeline itself. `skip` jumps to the end (a tap on anything longer than a second).
 */
export function useClock(code: string, totalMs: number) {
  const t = useSharedValue(0);
  const reduced = useReduced();
  const [playing, setPlaying] = useState(false);

  const play = useCallback(
    (onDone?: () => void) => {
      const factor = takePlay(code);
      const finish = () => {
        setPlaying(false);
        onDone?.();
      };
      setPlaying(true);
      t.value = 0;
      // Reduced motion: the final frame, reached by a short fade instead of the movement.
      const duration = reduced ? MOTION.reducedFadeMs : totalMs * factor;
      t.value = withTiming(totalMs, { duration, easing: Easing.linear }, (finished) => {
        if (finished) scheduleOnRN(finish);
      });
      return { reduced, durationMs: duration };
    },
    [code, reduced, t, totalMs],
  );

  const skip = useCallback(() => {
    t.value = totalMs;
  }, [t, totalMs]);

  const reset = useCallback(() => {
    t.value = 0;
    setPlaying(false);
  }, [t]);

  return { t, play, skip, reset, playing, reduced, skippable: totalMs > MOTION.skippableOverMs };
}

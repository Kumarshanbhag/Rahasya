import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, useReduced } from '../clock';
import { OrbitRings, type RingCue } from '../primitives/orbit-rings';

const S = MOTION.timeline.sync;
const SIZE = 40;
// Long enough to keep spinning for any sync; the clock stops when the sync ends.
const SPIN_MS = 60_000;

type Props = {
  /** syncing: rings spin around a small orb. done: they close into a circle, a check appears, then it all fades. */
  state: 'idle' | 'syncing' | 'done';
  orb: ReactNode;
  check: ReactNode;
  colors: string[];
  onHidden?: () => void;
};

/** Pulling the list down (or the web's sync button) fetching changes from other devices. */
export function SyncIndicator({ state, orb, check, colors, onHidden }: Props) {
  const reduced = useReduced();
  const t = useSharedValue(0);
  const shown = useSharedValue(0);
  const [cue, setCue] = useState<RingCue>({ draw: [0, 300], spinDegPerSec: 300 });

  useEffect(() => {
    if (state === 'syncing') {
      setCue({ draw: [0, 300], spinDegPerSec: 300 });
      shown.value = withTiming(1, { duration: reduced ? MOTION.reducedFadeMs : 250, easing: EASE.out });
      t.value = 0;
      if (!reduced) t.value = withTiming(SPIN_MS, { duration: SPIN_MS, easing: Easing.linear });
      return;
    }
    if (state === 'done') {
      // Resolve from wherever the spin has got to: close the rings, show the check, then fade.
      const from = t.value;
      setCue({ draw: [0, 1], spinDegPerSec: 300, close: [from, from + 300] });
      if (!reduced) t.value = withTiming(from + 300, { duration: 300, easing: Easing.linear });
      const hold = reduced ? 600 : S.check - 800;
      const hide = setTimeout(() => (shown.value = withTiming(0, { duration: reduced ? MOTION.reducedFadeMs : S.total - S.check, easing: EASE.out })), hold);
      const done = setTimeout(() => onHidden?.(), hold + (reduced ? MOTION.reducedFadeMs : S.total - S.check));
      return () => {
        clearTimeout(hide);
        clearTimeout(done);
      };
    }
    shown.value = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onHidden belongs to this sync.
  }, [state, reduced, shown, t]);

  const box = useAnimatedStyle(() => ({ opacity: shown.value, height: 52 * shown.value }));
  const checkStyle = useAnimatedStyle(() => ({ opacity: state === 'done' ? 1 : 0, transform: [{ scale: state === 'done' ? 1 : 0.4 }] }));

  if (state === 'idle') return null;
  return (
    <Animated.View accessibilityLiveRegion="polite" style={[{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, box]}>
      <View className="flex-row items-center gap-3 rounded-full border border-surface-edge bg-surface py-1.5 pl-1.5 pr-4">
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          {!reduced && (
            <View style={{ position: 'absolute', left: -10, top: -10 }}>
              <OrbitRings t={t} cue={cue} colors={colors} size={SIZE + 20} />
            </View>
          )}
          {state === 'done' ? <Animated.View style={checkStyle}>{check}</Animated.View> : orb}
        </View>
        <Text className="font-heading text-label text-foreground">{state === 'done' ? 'Up to date' : 'Syncing…'}</Text>
      </View>
    </Animated.View>
  );
}

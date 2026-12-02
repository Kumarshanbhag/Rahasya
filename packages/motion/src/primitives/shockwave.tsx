import { MOTION } from '@rahasya/config';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';
import { EASE, seg } from '../clock';

const { fromScale, toScale, peakOpacity, durationMs } = MOTION.shockwave;

/** A ring that bursts out from the centre once, starting invisible: the moment something is sealed. */
export function Shockwave({ t, at, size, color }: { t: SharedValue<number>; at: number; size: number; color: string }) {
  const style = useAnimatedStyle(() => {
    const p = seg(t.value, at, at + durationMs, EASE.out);
    const opacity = p === 0 || p === 1 ? 0 : p < 0.3 ? (p / 0.3) * peakOpacity : peakOpacity * (1 - (p - 0.3) / 0.7);
    return { opacity, transform: [{ scale: fromScale + (toScale - fromScale) * p }] };
  });
  return (
    <Animated.View
      aria-hidden
      style={[{ position: 'absolute', pointerEvents: 'none', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color }, style]}
    />
  );
}

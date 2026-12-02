import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

type Props = {
  /** How long the countdown lasts; the line shrinks to nothing over this time. */
  durationMs: number;
  colors: [string, string, ...string[]];
  /** Change it to start again from full. */
  playKey?: unknown;
};

/**
 * The gradient underline that counts down a timer: 30 s until the clipboard clears, 20 s until a revealed secret
 * hides, 5 s to undo a delete. It shows time passing, so it runs even with reduced motion.
 */
export function CountdownUnderline({ durationMs, colors, playKey }: Props) {
  const left = useSharedValue(1);
  useEffect(() => {
    left.value = 1;
    left.value = withTiming(0, { duration: durationMs, easing: Easing.linear });
  }, [left, durationMs, playKey]);
  const style = useAnimatedStyle(() => ({ width: `${left.value * 100}%` }));
  return (
    <Animated.View aria-hidden style={[styles.track, style]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ track: { height: 2, borderRadius: 1, overflow: 'hidden' } });

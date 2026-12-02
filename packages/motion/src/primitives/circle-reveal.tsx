import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

type Props = {
  /** 0 = nothing shown, 1 = the circle covers the whole window. */
  progress: SharedValue<number>;
  /** Centre of the circle, in window coordinates. */
  origin: { x: number; y: number };
  children: ReactNode;
};

/**
 * Shows its content inside a circle growing from (or shrinking to) one point: the iris that opens the vault from
 * the orb, closes it when it locks, and spreads a new theme from the tapped swatch. The content stays put while
 * the circle moves over it.
 */
export function CircleReveal({ progress, origin, children }: Props) {
  const { width, height } = useWindowDimensions();
  // Far enough to reach the corner furthest from the origin.
  const maxR = Math.hypot(Math.max(origin.x, width - origin.x), Math.max(origin.y, height - origin.y));
  const circle = useAnimatedStyle(() => {
    const r = Math.max(0.01, progress.value * maxR);
    return { left: origin.x - r, top: origin.y - r, width: r * 2, height: r * 2, borderRadius: r };
  });
  const content = useAnimatedStyle(() => {
    const r = Math.max(0.01, progress.value * maxR);
    return { left: r - origin.x, top: r - origin.y };
  });
  return (
    <View style={[StyleSheet.absoluteFill, styles.passThrough]}>
      <Animated.View style={[styles.circle, circle]}>
        <Animated.View style={[{ position: 'absolute', width, height }, content]}>{children}</Animated.View>
      </Animated.View>
    </View>
  );
}

// pointerEvents lives here, not inline: the web only supports box-none in styles created with StyleSheet.
const styles = StyleSheet.create({ circle: { position: 'absolute', overflow: 'hidden' }, passThrough: { pointerEvents: 'box-none' } });

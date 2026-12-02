import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect } from 'react';
import type { ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { EASE, useReduced } from '../clock';
import { staggerDelay } from '../timing';

type Props = ViewProps & {
  children: ReactNode;
  /** Position in a list that enters one item after another. */
  index?: number;
  /** Extra wait before this item's turn. */
  delayMs?: number;
};

/** Content entering the screen: rises a few pixels and fades in; lists enter one item after another. */
export function Rise({ children, index = 0, delayMs = 0, style, ...rest }: Props) {
  const reduced = useReduced();
  const p = useSharedValue(0);

  useEffect(() => {
    const duration = reduced ? MOTION.reducedFadeMs : MOTION.entrance.durationMs;
    p.value = withDelay(reduced ? 0 : delayMs + staggerDelay(index), withTiming(1, { duration, easing: EASE.out }));
  }, [p, index, delayMs, reduced]);

  const animated = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: reduced ? 0 : (1 - p.value) * MOTION.entrance.risePx }],
  }));

  return (
    <Animated.View {...rest} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

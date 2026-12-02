import { MOTION } from '@rahasya/config';
import { type ReactNode, useRef } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, useReduced } from '../clock';
import type { Rect } from '../handoff';

/**
 * Content that arrives from where it was on the previous screen: an entry's avatar gliding from its list row into
 * the entry page's header. It measures where it landed, then moves from the old place to the new one.
 */
export function Glide({ from, children }: { from?: Rect; children: ReactNode }) {
  const reduced = useReduced();
  const ref = useRef<View>(null);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const scale = useSharedValue(1);
  const started = useRef(false);

  function start() {
    if (!from || reduced || started.current) return;
    started.current = true;
    ref.current?.measureInWindow((x, y, width) => {
      const duration = MOTION.timeline.openEntry.grow;
      dx.value = from.x - x;
      dy.value = from.y - y;
      scale.value = width ? from.width / width : 1;
      dx.value = withTiming(0, { duration, easing: EASE.inOut });
      dy.value = withTiming(0, { duration, easing: EASE.inOut });
      scale.value = withTiming(1, { duration, easing: EASE.inOut });
    });
  }

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: dx.value }, { translateY: dy.value }, { scale: scale.value }] }));
  return (
    <View ref={ref} onLayout={start}>
      <Animated.View style={[{ transformOrigin: 'top left' }, style]}>{children}</Animated.View>
    </View>
  );
}

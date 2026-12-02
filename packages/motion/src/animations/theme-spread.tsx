import { MOTION } from '@rahasya/config';
import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, takePlay, useReduced } from '../clock';
import { CircleReveal } from '../primitives/circle-reveal';

type Spread = { id: number; origin: { x: number; y: number }; background: string; apply: () => void };

let current: Spread | null = null;
let nextId = 1;
const listeners = new Set<() => void>();
const set = (s: Spread | null) => {
  current = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/**
 * Switching theme: the new theme's background spreads in a circle from the tapped control, then the theme
 * applies and the circle fades away over it.
 */
export function spreadTheme(origin: { x: number; y: number }, background: string, apply: () => void) {
  set({ id: nextId++, origin, background, apply });
}

const FADE = 200;

function Spreading({ spread }: { spread: Spread }) {
  const reduced = useReduced();
  const progress = useSharedValue(reduced ? 1 : 0);
  const fade = useSharedValue(1);

  useEffect(() => {
    const duration = reduced ? 0 : MOTION.timeline.themeSwitch.total * takePlay('theme-switch');
    progress.value = withTiming(1, { duration, easing: EASE.inOut });
    const applied = setTimeout(() => {
      spread.apply();
      fade.value = withTiming(0, { duration: FADE });
    }, duration);
    const done = setTimeout(() => current?.id === spread.id && set(null), duration + FADE);
    return () => {
      clearTimeout(applied);
      clearTimeout(done);
    };
  }, [spread, reduced, progress, fade]);

  const style = useAnimatedStyle(() => ({ opacity: fade.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }, style]}>
      <CircleReveal progress={progress} origin={spread.origin}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: spread.background }]} />
      </CircleReveal>
    </Animated.View>
  );
}

/** Mounted once at the app root, above every screen. */
export function ThemeSpreadHost() {
  const spread = useSyncExternalStore(
    subscribe,
    () => current,
    () => current,
  );
  return spread ? <Spreading key={spread.id} spread={spread} /> : null;
}

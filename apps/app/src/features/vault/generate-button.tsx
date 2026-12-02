import { MOTION } from '@rahasya/config';
import { CipherText, EASE, useReduced } from '@rahasya/motion';
import { Icon, useTheme } from '@rahasya/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/** Generate: the refresh icon turns once and the label scrambles and locks again, letter by letter. */
export function GenerateButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { color } = useTheme();
  const reduced = useReduced();
  const turn = useSharedValue(0);
  const [plays, setPlays] = useState(0);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  function press() {
    onPress();
    setPlays((n) => n + 1);
    if (!reduced) turn.value = withTiming(turn.value + 360, { duration: MOTION.timeline.regenerate.spin, easing: EASE.inOut });
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Generate ${label}`}
      onPress={press}
      className="min-h-11 flex-row items-center gap-2 rounded-full bg-accent px-4"
    >
      <Animated.View style={style}>
        <Icon name="refresh" color={color.onAccent} size={16} />
      </Animated.View>
      {plays ? (
        <CipherText playKey={plays} text="Generate" mode="decrypt" stepMs={MOTION.cipher.regenerateStepMs} className="font-heading text-label text-on-accent" />
      ) : (
        <Text className="font-heading text-label text-on-accent">Generate</Text>
      )}
    </Pressable>
  );
}

/** The strength bar redraws from the left whenever a new password is generated. */
export function Redraw({ playKey, children }: { playKey: unknown; children: ReactNode }) {
  const reduced = useReduced();
  const p = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    p.value = 0;
    p.value = withTiming(1, { duration: MOTION.timeline.regenerate.total - MOTION.timeline.regenerate.spin, easing: EASE.out });
  }, [playKey, reduced, p]);
  const style = useAnimatedStyle(() => ({ opacity: 0.3 + 0.7 * p.value, transform: [{ scaleX: p.value }] }));
  return <Animated.View style={[{ transformOrigin: 'left' }, style]}>{children}</Animated.View>;
}

import { EASE, useReduced } from '@rahasya/motion';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '../icons';
import { useTheme } from '../theme';

const COPIED_MS = 1500;

/** Copy as an icon button. After a copy the icon pops into a check for a moment and the button says "Copied". */
export function CopyButton({ label, onCopy, size = 18 }: { label: string; onCopy: () => void; size?: number }) {
  const { color } = useTheme();
  const reduced = useReduced();
  const [copied, setCopied] = useState(false);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (!copied) return;
    const reset = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(reset);
  }, [copied]);

  function copy() {
    onCopy();
    setCopied(true);
    if (!reduced) pop.value = withSequence(withTiming(1.25, { duration: 120, easing: EASE.out }), withTiming(1, { duration: 180, easing: EASE.spring }));
  }

  const style = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Copied' : label}
      onPress={copy}
      className={`size-11 items-center justify-center rounded-full ${copied ? 'bg-accent' : 'bg-soft'}`}
    >
      <Animated.View style={style}>
        <Icon name={copied ? 'check' : 'copy'} color={copied ? color.onAccent : color.accent} size={size} />
      </Animated.View>
    </Pressable>
  );
}

import { Pressable, StyleSheet } from 'react-native';

/** Covers a long animation (over a second) so one tap anywhere skips to its end. */
export function SkipLayer({ onSkip }: { onSkip: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="Skip animation" onPress={onSkip} style={StyleSheet.absoluteFill} />;
}

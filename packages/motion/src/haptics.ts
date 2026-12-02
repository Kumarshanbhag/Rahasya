import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Android only, as the spec asks; the web has no haptics and expo-haptics does nothing there.
const on = Platform.OS === 'android';

/** A light tick when something succeeds (unlocked, entry sealed). */
export function tickSuccess() {
  if (on) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** A double tap for a wrong master password. */
export function tapTwiceFailure() {
  if (!on) return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  setTimeout(() => void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), 120);
}

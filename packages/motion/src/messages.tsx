import { CLIPBOARD_CLEAR_MS, MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, useReduced } from './clock';
import { CountdownUnderline } from './primitives/countdown-underline';

type Toast = { id: number; text: string; action?: { label: string; onPress: () => void }; durationMs: number };
type State = { pill?: { id: number; cleared: boolean }; toast?: Toast };

let state: State = {};
let nextId = 1;
const listeners = new Set<() => void>();
const emit = (next: State) => {
  state = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const CLEARED_SHOWN_MS = 1500;

/**
 * The copy pill: slides down from the top with an underline counting the 30 s until the clipboard clears, then says
 * "Clipboard cleared" and leaves. A new copy restarts it.
 */
export function showCopied() {
  const id = nextId++;
  emit({ ...state, pill: { id, cleared: false } });
  setTimeout(() => {
    if (state.pill?.id !== id) return;
    emit({ ...state, pill: { id, cleared: true } });
    setTimeout(() => state.pill?.id === id && emit({ ...state, pill: undefined }), CLEARED_SHOWN_MS);
  }, CLIPBOARD_CLEAR_MS);
}

/** A message at the bottom, optionally with an action (Undo) and an underline counting down until it goes. */
export function showToast(text: string, { action, durationMs = 3000 }: { action?: Toast['action']; durationMs?: number } = {}) {
  const id = nextId++;
  emit({ ...state, toast: { id, text, action, durationMs } });
  setTimeout(() => state.toast?.id === id && emit({ ...state, toast: undefined }), durationMs);
}

export const dismissToast = () => emit({ ...state, toast: undefined });

function Slide({ from, children }: { from: 'top' | 'bottom'; children: ReactNode }) {
  const reduced = useReduced();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: reduced ? MOTION.reducedFadeMs : MOTION.timeline.copy.pill, easing: EASE.out });
  }, [p, reduced]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: reduced ? 0 : (1 - p.value) * (from === 'top' ? -60 : 60) }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

// pointerEvents lives here, not inline: the web only supports box-none in styles created with StyleSheet.
const touch = StyleSheet.create({ passThrough: { pointerEvents: 'box-none' }, none: { pointerEvents: 'none' } });

type HostProps = {
  accent: [string, string, ...string[]];
  topInset?: number;
  bottomInset?: number;
  /** A wide browser window: the pill rises in the bottom-right corner, clear of the header buttons it would cover. */
  corner?: boolean;
};

/** Mounted once at the app root: draws the copy pill and the toast over every screen. */
export function MessageHost({ accent, topInset = 0, bottomInset = 0, corner = false }: HostProps) {
  const { pill, toast } = useSyncExternalStore(
    subscribe,
    () => state,
    () => state,
  );
  return (
    <View className="absolute inset-0" style={touch.passThrough}>
      {pill && (
        <View
          className={corner ? 'absolute right-6' : 'absolute inset-x-0 items-center'}
          style={[touch.none, corner ? { bottom: bottomInset + 24 } : { top: topInset + 12 }]}
        >
          <Slide key={pill.id} from={corner ? 'bottom' : 'top'}>
            <View
              accessibilityLiveRegion="polite"
              className="min-w-56 gap-2 rounded-full border border-surface-edge bg-background px-5 py-3"
              style={touch.none}
            >
              <Text className="text-center font-heading text-label text-foreground">{pill.cleared ? 'Clipboard cleared' : 'Copied. Clears in 30 s.'}</Text>
              {!pill.cleared && <CountdownUnderline durationMs={CLIPBOARD_CLEAR_MS} colors={accent} playKey={pill.id} />}
            </View>
          </Slide>
        </View>
      )}
      {toast && (
        <View className="absolute inset-x-0 items-center px-5" style={[touch.passThrough, { bottom: bottomInset + 24 }]}>
          <Slide key={toast.id} from="bottom">
            <View accessibilityLiveRegion="polite" className="min-w-64 max-w-[420px] gap-2 rounded-card border border-surface-edge bg-background px-5 py-3">
              <View className="flex-row items-center gap-4">
                <Text className="flex-1 font-heading text-label text-foreground">{toast.text}</Text>
                {toast.action && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={toast.action.label}
                    onPress={() => {
                      toast.action!.onPress();
                      dismissToast();
                    }}
                    className="min-h-11 justify-center px-2"
                  >
                    <Text className="font-heading text-label text-accent">{toast.action.label}</Text>
                  </Pressable>
                )}
              </View>
              <CountdownUnderline durationMs={toast.durationMs} colors={accent} playKey={toast.id} />
            </View>
          </Slide>
        </View>
      )}
    </View>
  );
}

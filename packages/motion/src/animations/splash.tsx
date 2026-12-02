import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, seg, useReduced } from '../clock';
import { CipherText } from '../primitives/cipher-text';
import { OrbitRings } from '../primitives/orbit-rings';
import { SkipLayer } from '../primitives/skip-layer';

const T = MOTION.timeline.splash;
const FADE_OUT = 250;

type Props = {
  /** The first launch on this device plays the full version; later launches the short one. */
  first: boolean;
  background: string;
  colors: string[];
  /** The keyhole mark that pops above the name. */
  keyhole: ReactNode;
  onDone: () => void;
};

/**
 * Opening the app: rings draw around a glass name plate, the letters scramble then decrypt into "Rahasya", the
 * rings fade into an underline, the keyhole pops above and "Decrypted, just for you." rises. A tap skips it.
 */
export function Splash({ first, background, colors, keyhole, onDone }: Props) {
  const reduced = useReduced();
  // The short version is the same timeline played faster.
  const k = first ? 1 : T.dailyTotal / T.total;
  const t = useSharedValue(reduced ? T.total : 0);
  const out = useSharedValue(1);
  const [ended, setEnded] = useState(false);

  function finish() {
    if (ended) return;
    setEnded(true);
    t.value = T.total;
    out.value = withTiming(0, { duration: FADE_OUT, easing: EASE.out });
    setTimeout(onDone, FADE_OUT);
  }

  useEffect(() => {
    if (reduced) {
      const done = setTimeout(finish, MOTION.reducedFadeMs);
      return () => clearTimeout(done);
    }
    t.value = withTiming(T.total, { duration: T.total * k, easing: Easing.linear });
    const done = setTimeout(finish, T.total * k);
    return () => clearTimeout(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Plays once, when the app opens.
  }, []);

  const rings = useAnimatedStyle(() => ({ opacity: 1 - seg(t.value, T.flatten, T.flatten + 300) }));
  const underline = useAnimatedStyle(() => ({ transform: [{ scaleX: seg(t.value, T.flatten, T.flatten + 300, EASE.inOut) }] }));
  const key = useAnimatedStyle(() => {
    const p = seg(t.value, T.keyhole, T.keyhole + 250, EASE.spring);
    return { opacity: Math.min(1, p * 2), transform: [{ scale: 0.4 + 0.6 * p }] };
  });
  const tagline = useAnimatedStyle(() => {
    const p = seg(t.value, T.tagline, T.total);
    return { opacity: p, transform: [{ translateY: (1 - p) * MOTION.entrance.risePx }] };
  });
  const whole = useAnimatedStyle(() => ({ opacity: out.value }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: background, alignItems: 'center', justifyContent: 'center' }, whole]}>
      <Animated.View style={[{ marginBottom: 12 }, key]}>{keyhole}</Animated.View>
      <View style={{ width: 300, height: 96, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ position: 'absolute', left: -40, top: -142 }, rings]}>
          <OrbitRings
            t={t}
            cue={{ draw: [T.rings, T.rings + MOTION.rings.drawMs], turn: [T.rings + MOTION.rings.drawMs, T.flatten] }}
            colors={colors}
            size={380}
          />
        </Animated.View>
        <View className="h-24 w-[300px] items-center justify-center rounded-[34px] border border-surface-edge bg-surface">
          {reduced ? (
            <Text className="font-heading text-display text-foreground">Rahasya</Text>
          ) : (
            <CipherText
              text="Rahasya"
              mode="decrypt"
              startMs={(T.decrypt - T.scramble) * k}
              stepMs={MOTION.cipher.splashStepMs * k}
              className="font-heading text-display text-foreground"
            />
          )}
        </View>
        <Animated.View style={[{ position: 'absolute', bottom: 14, width: 140, height: 2, borderRadius: 1, backgroundColor: colors[0] }, underline]} />
      </View>
      <Animated.View style={[{ marginTop: 20 }, tagline]}>
        <Text className="font-body text-body text-muted">Decrypted, just for you.</Text>
      </Animated.View>
      {!ended && <SkipLayer onSkip={finish} />}
    </Animated.View>
  );
}

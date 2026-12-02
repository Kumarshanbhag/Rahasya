import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, seg, takePlay, useReduced } from '../clock';
import { tickSuccess } from '../haptics';
import { CipherText } from '../primitives/cipher-text';
import { OrbitRings } from '../primitives/orbit-rings';
import { Shockwave } from '../primitives/shockwave';
import { SkipLayer } from '../primitives/skip-layer';

const A = MOTION.timeline.addEntry;
const ORB = 150;
const CARD = { width: 280, height: 72 };

type Props = {
  /** The labels of the fields being sealed; their values are never shown here, only scrambling into dots. */
  fields: string[];
  name: string;
  orb: ReactNode;
  /** The entry's card as it will look in the list (avatar and name). */
  card: ReactNode;
  colors: string[];
  background: string;
  onDone: () => void;
};

function Chip({ t, label, index, toOrb }: { t: SharedValue<number>; label: string; index: number; toOrb: number }) {
  const from = A.stream + index * A.streamStep;
  const style = useAnimatedStyle(() => {
    const p = seg(t.value, from, from + 500, EASE.inOut);
    return { opacity: seg(t.value, 0, 300) * (1 - p), transform: [{ translateY: p * toOrb }, { scale: 1 - 0.7 * p }] };
  });
  return (
    <Animated.View style={style} className="flex-row items-center gap-3 rounded-full border border-accent bg-surface px-4 py-2">
      <Text className="font-heading text-label text-foreground">{label}</Text>
      <CipherText
        text="••••••••"
        mode="encrypt"
        stepMs={MOTION.cipher.addEntryStepMs}
        startMs={A.scramble + index * MOTION.cipher.addEntryStepMs}
        className="font-mono text-label text-muted"
      />
    </Animated.View>
  );
}

/**
 * Saving a new entry: its fields scramble, the orb pops and its rings turn while "Encrypting" counts to 100%, the
 * fields stream into the orb, the keyhole flashes, the orb becomes the entry's card with a shockwave and
 * "Encrypted and sealed", then the card flies down into the list. A tap skips to the end.
 */
export function Seal({ fields, name, orb, card, colors, background, onDone }: Props) {
  const reduced = useReduced();
  const { height } = useWindowDimensions();
  const t = useSharedValue(reduced ? A.fly : 0);
  const [percent, setPercent] = useState(reduced ? 100 : 0);
  const [finished, setFinished] = useState(false);

  function finish() {
    if (finished) return;
    setFinished(true);
    tickSuccess();
    onDone();
  }

  useEffect(() => {
    if (reduced) {
      const done = setTimeout(finish, MOTION.reducedFadeMs);
      return () => clearTimeout(done);
    }
    const factor = takePlay('add-entry');
    t.value = withTiming(A.total, { duration: A.total * factor, easing: Easing.linear });
    const started = Date.now();
    const count = setInterval(() => {
      const elapsed = (Date.now() - started) / factor;
      setPercent(Math.round(100 * Math.min(1, Math.max(0, (elapsed - A.orb) / (A.keyhole - A.orb)))));
    }, MOTION.cipher.frameMs);
    const done = setTimeout(finish, A.total * factor);
    return () => {
      clearInterval(count);
      clearTimeout(done);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Plays once per save.
  }, []);

  function skip() {
    t.value = A.total;
    finish();
  }

  const veil = useAnimatedStyle(() => ({ opacity: 0.94 * seg(t.value, 0, 300) * (1 - seg(t.value, A.fly + 300, A.total)) }));
  const orbStyle = useAnimatedStyle(() => {
    const pop = seg(t.value, A.orb, A.orb + 250, EASE.spring);
    const morph = seg(t.value, A.morph, A.shockwave, EASE.inOut);
    return { opacity: Math.min(1, pop * 2) * (1 - morph), transform: [{ scale: (0.4 + 0.6 * pop) * (1 - 0.3 * morph) }] };
  });
  const flash = useAnimatedStyle(() => ({ opacity: 0.9 * seg(t.value, A.keyhole, A.keyhole + 100) * (1 - seg(t.value, A.keyhole + 100, A.keyhole + 400)) }));
  const cardStyle = useAnimatedStyle(() => {
    const appear = seg(t.value, A.morph, A.shockwave, EASE.inOut);
    const fly = seg(t.value, A.fly, A.total, EASE.inOut);
    return {
      opacity: appear * (1 - fly * 0.8),
      transform: [{ translateY: fly * height * 0.4 }, { scale: (0.6 + 0.4 * appear) * (1 - 0.3 * fly) }],
    };
  });
  const sealed = useAnimatedStyle(() => ({ opacity: seg(t.value, A.shockwave, A.shockwave + 300) * (1 - seg(t.value, A.fly, A.fly + 300)) }));
  const working = useAnimatedStyle(() => ({ opacity: seg(t.value, A.orb, A.orb + 200) * (1 - seg(t.value, A.morph, A.morph + 200)) }));
  const rings = ORB * 1.3;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityLiveRegion="polite" accessibilityLabel={`Encrypting ${name}`}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: background }, veil]} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: height * 0.18 }]}>
        <View style={{ width: CARD.width, height: ORB, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' }, orbStyle]}>
            <View style={{ position: 'absolute', left: (ORB - rings) / 2, top: (ORB - rings) / 2 }}>
              <OrbitRings t={t} cue={{ draw: [A.orb, A.orb + 300], turn: [A.orb + 300, A.keyhole] }} colors={colors} size={rings} />
            </View>
            {orb}
            <Animated.View
              style={[{ position: 'absolute', width: ORB * 0.3, height: ORB * 0.3, borderRadius: ORB * 0.15, backgroundColor: '#FFFFFF' }, flash]}
            />
          </Animated.View>
          <Shockwave t={t} at={A.shockwave} size={CARD.width} color={colors[0] ?? '#FFFFFF'} />
          <Animated.View style={[{ position: 'absolute', width: CARD.width }, cardStyle]}>{card}</Animated.View>
        </View>
        <Animated.View style={[{ marginTop: 16 }, working]}>
          <Text className="font-mono text-label text-muted">Encrypting {percent}%</Text>
        </Animated.View>
        <Animated.View style={[{ marginTop: 4 }, sealed]}>
          <Text className="font-heading text-body text-foreground">Encrypted and sealed</Text>
        </Animated.View>
        <View style={{ marginTop: 24, gap: 10, alignItems: 'center' }}>
          {fields.map((label, i) => (
            <Chip key={label} t={t} label={label} index={i} toOrb={-(110 + i * 46)} />
          ))}
        </View>
      </View>
      {!finished && <SkipLayer onSkip={skip} />}
    </View>
  );
}

import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, seg, takePlay, useReduced } from '../clock';
import { tickSuccess } from '../haptics';
import { CipherText } from '../primitives/cipher-text';
import { OrbitRings } from '../primitives/orbit-rings';
import { SkipLayer } from '../primitives/skip-layer';

const U = MOTION.timeline.updateEntry;
const ORB = 150;
const CARD_WIDTH = 280;
const MARK = { edited: '✎', new: '+', removed: '−' } as const;

export type FieldChange = { label: string; change: 'same' | 'edited' | 'new' | 'removed' };

/** The chips on the sealed card: at most three, then "+N more". */
export function changeChips(changes: FieldChange[]) {
  const changed = changes.filter((c) => c.change !== 'same');
  const shown = changed.slice(0, U.maxChips).map((c) => `${MARK[c.change as keyof typeof MARK]} ${c.label}`);
  return changed.length > U.maxChips ? [...shown, `+${changed.length - U.maxChips} more`] : shown;
}

type Props = {
  changes: FieldChange[];
  name: string;
  /** The entry's new version number, shown as a badge on the card when known. */
  version?: number;
  orb: ReactNode;
  /** The entry's card (avatar and name); the change chips are added under it. */
  card: ReactNode;
  colors: string[];
  background: string;
  onDone: () => void;
};

function Row({ t, item, streamIndex }: { t: SharedValue<number>; item: FieldChange; streamIndex: number }) {
  const streams = streamIndex >= 0;
  const from = U.stream + streamIndex * U.streamStep;
  const style = useAnimatedStyle(() => {
    if (item.change === 'same') return { opacity: 1 - (1 - U.dimOpacity) * seg(t.value, 0, 300) };
    if (item.change === 'removed') return { opacity: 1 - seg(t.value, U.stream + 200, U.stream + 800) };
    if (!streams) return { opacity: 1 - seg(t.value, U.stream, U.stream + 400) };
    const p = seg(t.value, from, from + 500, EASE.inOut);
    return { opacity: 1 - p, transform: [{ translateY: -p * 140 }, { scale: 1 - 0.7 * p }] };
  });
  return (
    <Animated.View style={style} className="flex-row items-center gap-3 rounded-full border border-surface-edge bg-surface px-4 py-2">
      <Text className={`font-heading text-label text-foreground ${item.change === 'removed' ? 'line-through' : ''}`}>{item.label}</Text>
      {(item.change === 'edited' || item.change === 'new') && (
        <CipherText text="••••••••" mode="encrypt" stepMs={MOTION.cipher.addEntryStepMs} startMs={from} className="font-mono text-label text-muted" />
      )}
    </Animated.View>
  );
}

/**
 * Saving changes to an entry: unchanged fields dim, edited and new ones scramble and stream into the orb (removed
 * ones strike through and dissolve without it), "Re-encrypting N changes", then the orb becomes the card with
 * its change chips and version badge, and the card settles into the page. A tap skips to the end.
 */
export function Reseal({ changes, name, version, orb, card, colors, background, onDone }: Props) {
  const reduced = useReduced();
  const { height } = useWindowDimensions();
  const t = useSharedValue(reduced ? U.total : 0);
  const [finished, setFinished] = useState(false);
  const streamed = changes.filter((c) => c.change === 'edited' || c.change === 'new').slice(0, U.maxStreamed);
  const count = changes.filter((c) => c.change !== 'same').length;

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
    const factor = takePlay('update-entry');
    t.value = withTiming(U.total, { duration: U.total * factor, easing: Easing.linear });
    const done = setTimeout(finish, U.total * factor);
    return () => clearTimeout(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Plays once per save.
  }, []);

  function skip() {
    t.value = U.total;
    finish();
  }

  const veil = useAnimatedStyle(() => ({ opacity: 0.94 * seg(t.value, 0, 300) * (1 - seg(t.value, U.settle + 400, U.total)) }));
  const orbStyle = useAnimatedStyle(() => {
    const pop = seg(t.value, U.stream - 200, U.stream + 50, EASE.spring);
    const morph = seg(t.value, U.morph, U.morph + 400, EASE.inOut);
    return { opacity: Math.min(1, pop * 2) * (1 - morph), transform: [{ scale: (0.4 + 0.6 * pop) * (1 - 0.3 * morph) }] };
  });
  const cardStyle = useAnimatedStyle(() => {
    const appear = seg(t.value, U.morph, U.morph + 400, EASE.inOut);
    const settle = seg(t.value, U.settle, U.total, EASE.inOut);
    return { opacity: appear * (1 - settle * 0.6), transform: [{ translateY: -settle * height * 0.12 }, { scale: 0.6 + 0.4 * appear }] };
  });
  const status = useAnimatedStyle(() => ({ opacity: seg(t.value, U.stream, U.stream + 200) * (1 - seg(t.value, U.morph, U.morph + 200)) }));
  const rings = ORB * 1.3;

  return (
    <View style={StyleSheet.absoluteFill} accessibilityLiveRegion="polite" accessibilityLabel={`Re-encrypting ${name}`}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: background }, veil]} />
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: height * 0.18 }]}>
        <View style={{ width: CARD_WIDTH, height: ORB, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ width: ORB, height: ORB, alignItems: 'center', justifyContent: 'center' }, orbStyle]}>
            <View style={{ position: 'absolute', left: (ORB - rings) / 2, top: (ORB - rings) / 2 }}>
              <OrbitRings t={t} cue={{ draw: [U.stream - 200, U.stream + 200], turn: [U.stream + 200, U.morph] }} colors={colors} size={rings} />
            </View>
            {orb}
          </Animated.View>
          <Animated.View style={[{ position: 'absolute', width: CARD_WIDTH, gap: 8 }, cardStyle]}>
            {card}
            <View className="flex-row flex-wrap items-center gap-1.5">
              {changeChips(changes).map((chip) => (
                <View key={chip} className="rounded-full bg-soft px-2.5 py-1">
                  <Text className="font-heading text-caption text-foreground">{chip}</Text>
                </View>
              ))}
              {version !== undefined && (
                <View className="rounded-full bg-accent px-2.5 py-1">
                  <Text className="font-heading text-caption text-on-accent">v{version}</Text>
                </View>
              )}
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[{ marginTop: 16 }, status]}>
          <Text className="font-mono text-label text-muted">
            Re-encrypting {count} {count === 1 ? 'change' : 'changes'}
          </Text>
        </Animated.View>
        <View style={{ marginTop: 24, gap: 10, alignItems: 'center' }}>
          {changes.map((item) => (
            <Row key={item.label} t={t} item={item} streamIndex={streamed.indexOf(item)} />
          ))}
        </View>
      </View>
      {!finished && <SkipLayer onSkip={skip} />}
    </View>
  );
}

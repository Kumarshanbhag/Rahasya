import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, seg, takePlay, useReduced } from '../clock';
import { OrbitRings, type RingCue } from '../primitives/orbit-rings';

const U = MOTION.timeline.unlock;
const W = MOTION.timeline.wrongPassword;
const L = MOTION.timeline.lock;

/**
 * working: the master password is being checked (keys derived on the device); the rings draw and turn meanwhile.
 * failure: wrong password; the rings strain and spring back, the keyhole flashes red, then onFailureDone.
 * locked: arriving from the vault after Lock; the orb appears and the rings draw and close around it.
 * Success continues on the vault page (UnlockIris), because the unlock screen closes as soon as the vault opens.
 */
export type OrbPhase = 'idle' | 'working' | 'failure' | 'locked';

const CUES: Record<OrbPhase, RingCue> = {
  idle: { draw: [0, 1] },
  working: { draw: [U.rings, U.rings + MOTION.rings.drawMs], turn: [U.rings + MOTION.rings.drawMs, U.close] },
  failure: {
    draw: [U.rings, U.rings + MOTION.rings.drawMs],
    turn: [U.rings + MOTION.rings.drawMs, U.close],
    strain: [W.strain, W.clear],
    fade: [W.clear, W.total],
  },
  locked: { draw: [L.rings, L.rings + 300], close: [L.rings + 300, L.locked], fade: [L.locked + 100, L.total] },
};

type Props = {
  phase: OrbPhase;
  /** The static glass orb, drawn by the app. */
  orb: ReactNode;
  colors: string[];
  failureColor: string;
  size?: number;
  /** Wrong password: when the message should appear and the field clear. */
  onFailureDone?: () => void;
};

export function OrbStage({ phase, orb, colors, failureColor, size = 150, onFailureDone }: Props) {
  const reduced = useReduced();
  const t = useSharedValue(phase === 'locked' ? L.orb : 0);

  useEffect(() => {
    if (phase === 'idle') {
      t.value = 0;
      return;
    }
    if (reduced) {
      t.value = phase === 'locked' ? L.total : 0;
      if (phase === 'failure') {
        const done = setTimeout(() => onFailureDone?.(), MOTION.reducedFadeMs);
        return () => clearTimeout(done);
      }
      return;
    }
    const factor = takePlay(phase === 'failure' ? 'wrongPassword' : phase === 'locked' ? 'lock' : 'unlock');
    const [from, to] = phase === 'working' ? [0, U.close] : phase === 'failure' ? [Math.max(t.value, W.strain - 200), W.total] : [L.orb, L.total];
    t.value = from;
    t.value = withTiming(to, { duration: (to - from) * factor, easing: Easing.linear });
    if (phase === 'failure') {
      // The message appears at its moment in the timeline, not when the animation has fully settled.
      const done = setTimeout(() => onFailureDone?.(), Math.max(0, W.message - from) * factor);
      return () => clearTimeout(done);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onFailureDone belongs to this attempt; a new phase starts a new one.
  }, [phase, reduced, t]);

  const orbStyle = useAnimatedStyle(() => {
    if (phase !== 'locked') return { opacity: 1, transform: [{ scale: 1 }] };
    const p = seg(t.value, L.orb, L.orb + 150, EASE.spring);
    return { opacity: Math.min(1, p * 1.5), transform: [{ scale: 0.6 + 0.4 * p }] };
  });
  const flashStyle = useAnimatedStyle(() => {
    if (phase !== 'failure') return { opacity: 0 };
    const up = seg(t.value, W.keyhole, W.keyhole + 60, EASE.out);
    const down = seg(t.value, W.keyhole + 60, W.clear, EASE.out);
    return { opacity: 0.85 * up * (1 - down) };
  });

  const rings = size * 1.3;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', left: (size - rings) / 2, top: (size - rings) / 2, width: rings, height: rings }}>
        <OrbitRings t={t} cue={CUES[phase]} colors={colors} size={rings} />
      </View>
      <Animated.View style={orbStyle}>{orb}</Animated.View>
      <Animated.View
        aria-hidden
        style={[
          { position: 'absolute', pointerEvents: 'none', width: size * 0.3, height: size * 0.3, borderRadius: size * 0.15, backgroundColor: failureColor },
          flashStyle,
        ]}
      />
    </View>
  );
}

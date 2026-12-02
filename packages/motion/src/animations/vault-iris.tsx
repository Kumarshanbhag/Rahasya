import { MOTION } from '@rahasya/config';
import { type ReactNode, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { EASE, seg, takePlay, useReduced } from '../clock';
import { CircleReveal } from '../primitives/circle-reveal';
import { OrbitRings } from '../primitives/orbit-rings';

const U = MOTION.timeline.unlock;
const L = MOTION.timeline.lock;
// The vault's part of the unlock, measured from the moment the rings start closing.
const CLOSE = U.iris - U.close;
const IRIS = 450;
const END = U.total - U.close;

type Props = {
  /** Where the unlock orb was, in window coordinates; without it the vault simply appears. */
  arriveFrom?: { x: number; y: number };
  /** Lock was pressed: the vault closes inward in a circle, then onClosed (go to the unlock screen). */
  closing?: boolean;
  onClosed?: () => void;
  orb: ReactNode;
  colors: string[];
  children: ReactNode;
  size?: number;
};

/**
 * The vault's edges. Unlocking ends here: around the orb's last position the rings close and the keyhole flashes
 * white, then the vault opens in a circle from that point. Locking starts here: the vault closes in a circle
 * towards where the orb will appear.
 */
export function VaultIris({ arriveFrom, closing = false, onClosed, orb, colors, children, size = 150 }: Props) {
  const reduced = useReduced();
  const { width, height } = useWindowDimensions();
  const t = useSharedValue(0);
  const reveal = useSharedValue(arriveFrom && !reduced ? 0 : 1);
  const [overlay, setOverlay] = useState(!!arriveFrom && !reduced);
  // The unlock orb sits in the upper part of the screen; locking closes towards there.
  const centre = arriveFrom ?? { x: width / 2, y: height * 0.38 };

  useEffect(() => {
    if (!arriveFrom || reduced) return;
    const factor = takePlay('unlock-iris');
    t.value = withTiming(END, { duration: END * factor, easing: Easing.linear });
    const open = setTimeout(() => (reveal.value = withTiming(1, { duration: IRIS * factor, easing: EASE.inOut })), CLOSE * factor);
    const done = setTimeout(() => setOverlay(false), END * factor);
    return () => {
      clearTimeout(open);
      clearTimeout(done);
    };
  }, [arriveFrom, reduced, reveal, t]);

  useEffect(() => {
    if (!closing) return;
    const duration = reduced ? MOTION.reducedFadeMs : L.close * takePlay('lock-iris');
    reveal.value = withTiming(0, { duration, easing: EASE.inOut });
    const done = setTimeout(() => onClosed?.(), duration);
    return () => clearTimeout(done);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClosed belongs to this close.
  }, [closing, reduced, reveal]);

  const orbStyle = useAnimatedStyle(() => ({ opacity: 1 - seg(t.value, CLOSE, CLOSE + 300) }));
  const flash = useAnimatedStyle(() => ({ opacity: 0.9 * seg(t.value, 0, CLOSE / 2) * (1 - seg(t.value, CLOSE / 2, CLOSE + 100)) }));
  const rings = size * 1.3;

  return (
    <View style={StyleSheet.absoluteFill}>
      <CircleReveal progress={reveal} origin={centre}>
        {children}
      </CircleReveal>
      {overlay && arriveFrom && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              pointerEvents: 'none',
              left: centre.x - size / 2,
              top: centre.y - size / 2,
              width: size,
              height: size,
              alignItems: 'center',
              justifyContent: 'center',
            },
            orbStyle,
          ]}
        >
          <View style={{ position: 'absolute', left: (size - rings) / 2, top: (size - rings) / 2 }}>
            <OrbitRings t={t} cue={{ close: [0, CLOSE] }} colors={colors} size={rings} />
          </View>
          {orb}
          <Animated.View
            style={[{ position: 'absolute', width: size * 0.3, height: size * 0.3, borderRadius: size * 0.15, backgroundColor: '#FFFFFF' }, flash]}
          />
        </Animated.View>
      )}
    </View>
  );
}

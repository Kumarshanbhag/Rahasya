import { MOTION } from '@rahasya/config';
import { useId } from 'react';
import Animated, { type SharedValue, useAnimatedProps, useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, Ellipse, G, LinearGradient, Stop } from 'react-native-svg';
import { EASE, seg } from '../clock';

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

const { rx, ry, anglesDeg, closeScaleY, strainScaleY } = MOTION.rings;
const BOX = 240;
/** Perimeter of one ring (Ramanujan's approximation), for drawing its outline. */
const LENGTH = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));

/** The moments the rings react to, in the clock's milliseconds. Leave a stage out to skip it. */
export type RingCue = {
  draw?: [number, number];
  turn?: [number, number];
  /** Flatten into a circle around the orb. */
  close?: [number, number];
  /** Wrong password: stretch, spring back. */
  strain?: [number, number];
  fade?: [number, number];
  /** Keep spinning while waiting (syncing, deriving keys): degrees per second. */
  spinDegPerSec?: number;
};

type Props = {
  t: SharedValue<number>;
  cue: RingCue;
  colors: string[];
  size?: number;
};

function Ring({ t, cue, angle, gradient }: { t: SharedValue<number>; cue: RingCue; angle: number; gradient: string }) {
  const props = useAnimatedProps(() => {
    const drawn = cue.draw ? seg(t.value, cue.draw[0], cue.draw[1]) : 1;
    const closing = cue.close ? seg(t.value, cue.close[0], cue.close[1], EASE.inOut) : 0;
    // Strain stretches the rings, then springs back past rest and settles.
    let strain = 0;
    if (cue.strain) {
      const s = seg(t.value, cue.strain[0], cue.strain[1], EASE.linear);
      strain = s < 0.4 ? s / 0.4 : Math.max(0, 1 - (s - 0.4) / 0.6) * Math.cos((s - 0.4) * 8);
    }
    return {
      strokeDashoffset: LENGTH * (1 - drawn),
      ry: ry * (1 + (closeScaleY - 1) * closing) * (1 + (strainScaleY - 1) * strain),
    };
  });
  return (
    <G transform={`rotate(${angle} ${BOX / 2} ${BOX / 2})`}>
      <AnimatedEllipse
        cx={BOX / 2}
        cy={BOX / 2}
        rx={rx}
        fill="none"
        stroke={`url(#${gradient})`}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeDasharray={LENGTH}
        animatedProps={props}
      />
    </G>
  );
}

/** The three orbit rings around the orb: they draw, turn, flatten into a circle, or strain and spring back. */
export function OrbitRings({ t, cue, colors, size = BOX }: Props) {
  const gradient = `rings-${useId().replace(/[^\w-]/g, '')}`;
  const style = useAnimatedStyle(() => {
    const turned = cue.turn ? MOTION.rings.turnDeg * seg(t.value, cue.turn[0], cue.turn[1], EASE.inOut) : 0;
    const spun = cue.spinDegPerSec ? (t.value / 1000) * cue.spinDegPerSec : 0;
    const faded = cue.fade ? 1 - seg(t.value, cue.fade[0], cue.fade[1]) : 1;
    return { opacity: faded, transform: [{ rotate: `${turned + spun}deg` }] };
  });
  return (
    <Animated.View aria-hidden style={[{ width: size, height: size, position: 'absolute', pointerEvents: 'none' }, style]}>
      <Svg width={size} height={size} viewBox={`0 0 ${BOX} ${BOX}`}>
        <Defs>
          <LinearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
            {colors.map((c, i) => (
              <Stop key={c} offset={i / Math.max(1, colors.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        {anglesDeg.map((angle) => (
          <Ring key={angle} t={t} cue={cue} angle={angle} gradient={gradient} />
        ))}
      </Svg>
    </Animated.View>
  );
}

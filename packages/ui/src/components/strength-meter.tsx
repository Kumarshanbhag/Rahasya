import { Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { decorative } from '../decorative';
import { useTheme } from '../theme';

export type StrengthScore = 0 | 1 | 2 | 3 | 4;

const LABEL = ['Weak', 'Weak', 'Fair', 'Strong', 'Very strong'] as const;
const BAR = ['bg-danger', 'bg-danger', 'bg-warning', 'bg-success', 'bg-success'] as const;
const TEXT = ['text-danger', 'text-danger', 'text-warning', 'text-success', 'text-success'] as const;
const TONE = ['danger', 'danger', 'warning', 'success', 'success'] as const;
const RING = { size: 96, stroke: 8 };

/** How hard a password is to guess: four bars (or a ring) plus a word, so colour is never the only signal. */
export function StrengthMeter({ score, variant = 'bar' }: { score: StrengthScore; variant?: 'bar' | 'ring' }) {
  const { color } = useTheme();
  const a11y = {
    accessible: true,
    accessibilityRole: 'progressbar',
    accessibilityLabel: 'Password strength',
    'aria-valuemin': 0,
    'aria-valuemax': 4,
    'aria-valuenow': score,
    'aria-valuetext': LABEL[score],
  } as const;

  if (variant === 'ring') {
    const r = (RING.size - RING.stroke) / 2;
    const length = 2 * Math.PI * r;
    return (
      <View {...a11y} className="items-center justify-center" style={{ width: RING.size, height: RING.size }}>
        <Svg width={RING.size} height={RING.size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }} {...decorative}>
          <Circle cx={RING.size / 2} cy={RING.size / 2} r={r} stroke={color.soft} strokeWidth={RING.stroke} fill="none" />
          <Circle
            cx={RING.size / 2}
            cy={RING.size / 2}
            r={r}
            stroke={color[TONE[score]]}
            strokeWidth={RING.stroke}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${(length * Math.max(score, 1)) / 4} ${length}`}
          />
        </Svg>
        <Text className={`px-2 text-center font-heading text-caption ${TEXT[score]}`}>{LABEL[score]}</Text>
      </View>
    );
  }

  return (
    <View {...a11y} className="gap-1.5 px-1.5">
      <View className="flex-row gap-1.5">
        {[1, 2, 3, 4].map((bar) => (
          <View key={bar} className={`h-1.5 flex-1 rounded-full ${bar <= score ? BAR[score] : 'bg-soft'}`} />
        ))}
      </View>
      <Text className={`font-heading text-label ${TEXT[score]}`}>{LABEL[score]}</Text>
    </View>
  );
}

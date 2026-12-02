import type { Theme } from '@rahasya/tokens';
import { LinearGradient } from 'expo-linear-gradient';
import { type GestureResponderEvent, Pressable, Text, View } from 'react-native';
import { gradientPoints, stops } from '../theme';

type Props = {
  theme: Theme;
  selected: boolean;
  /** Gets the press, so a theme switch can spread from where the finger was. */
  onPress: (e: GestureResponderEvent) => void;
};

/**
 * A small preview of a theme, drawn in that theme's own colours whatever theme is on screen: its background, its
 * lights and its accent. The chosen one has a 2 px accent ring, 3 px out from the tile.
 */
export function ThemeSwatch({ theme, selected, onPress }: Props) {
  const { color } = theme;
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={theme.name} aria-checked={selected} onPress={onPress} className="flex-1 items-center gap-2">
      <View className={`w-full rounded-card border-2 p-[3px] ${selected ? 'border-accent' : 'border-transparent'}`}>
        <View className="h-20 w-full overflow-hidden rounded-[18px] border" style={{ backgroundColor: color.background, borderColor: color.surfaceEdge }}>
          <View className="absolute -left-4 -top-4 size-16 rounded-full opacity-60" style={{ backgroundColor: color.aurora[0] }} />
          <View className="absolute -bottom-5 -right-3 size-14 rounded-full opacity-50" style={{ backgroundColor: color.aurora[1] }} />
          <LinearGradient
            colors={stops(color.accentGradient)}
            {...gradientPoints(color.accentAngle)}
            style={{ position: 'absolute', bottom: 12, left: 12, height: 8, width: 40, borderRadius: 999 }}
          />
        </View>
      </View>
      <Text className={`font-heading text-label ${selected ? 'text-foreground' : 'text-muted'}`}>{theme.name}</Text>
    </Pressable>
  );
}

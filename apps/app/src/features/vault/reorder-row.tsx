import { space } from '@rahasya/tokens';
import { Icon, useTheme } from '@rahasya/ui';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { LinearTransition, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

type Props = {
  label: string;
  index: number;
  count: number;
  /** The row's height including the gap below it, for working out where a drag lands. */
  onHeight: (index: number, height: number) => void;
  /** A drag ended this far from where it started. */
  onDrop: (from: number, dy: number) => void;
  onMove: (from: number, to: number) => void;
  children: ReactNode;
};

const LIFT_MS = 150;

/**
 * A field that can be dragged to a new place by its grip. The row lifts and follows the finger; on release it takes
 * its new place and the others slide to make room. Screen readers get Move up and Move down actions instead, and
 * keyboards the arrow keys, since neither can drag.
 * ponytail: rows make room on release, not live while dragging; follow the finger with neighbours if it feels stiff.
 */
export function ReorderRow({ label, index, count, onHeight, onDrop, onMove, children }: Props) {
  const { color } = useTheme();
  const y = useSharedValue(0);
  const lifted = useSharedValue(0);
  const move = (to: number) => to >= 0 && to < count && onMove(index, to);

  const pan = Gesture.Pan()
    .onStart(() => {
      lifted.value = withTiming(1, { duration: LIFT_MS });
    })
    .onUpdate((e) => {
      y.value = e.translationY;
    })
    .onEnd((e) => {
      scheduleOnRN(onDrop, index, e.translationY);
    })
    .onFinalize(() => {
      y.value = 0;
      lifted.value = withTiming(0, { duration: LIFT_MS });
    });

  const style = useAnimatedStyle(() => ({
    zIndex: lifted.value > 0 ? 1 : 0,
    transform: [{ translateY: y.value }, { scale: 1 + 0.02 * lifted.value }],
  }));

  return (
    <Animated.View
      layout={LinearTransition}
      onLayout={(e) => onHeight(index, e.nativeEvent.layout.height + space[5])}
      style={style}
      className="flex-row items-start gap-1"
    >
      <GestureDetector gesture={pan}>
        <View
          accessible
          focusable
          accessibilityRole="button"
          accessibilityLabel={`Reorder ${label}`}
          accessibilityHint="Drag to move it, or use the actions to move it up or down"
          accessibilityActions={[
            { name: 'moveUp', label: 'Move up' },
            { name: 'moveDown', label: 'Move down' },
          ]}
          onAccessibilityAction={(e) => move(e.nativeEvent.actionName === 'moveUp' ? index - 1 : index + 1)}
          {...(Platform.OS === 'web' && {
            onKeyDown: (e: { key: string; preventDefault: () => void }) => {
              if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
              e.preventDefault();
              move(e.key === 'ArrowUp' ? index - 1 : index + 1);
            },
          })}
          className="mt-7 h-14 w-8 cursor-grab items-center justify-center"
        >
          <Icon name="grip" color={color.muted} />
        </View>
      </GestureDetector>
      <View className="flex-1">{children}</View>
    </Animated.View>
  );
}

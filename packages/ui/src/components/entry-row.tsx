import { MOTION } from '@rahasya/config';
import { CipherText, EASE, type Rect, useReduced } from '@rahasya/motion';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Icon } from '../icons';
import { useTheme } from '../theme';
import { CopyButton } from './copy-button';

const AVATAR_COLOURS = ['bg-[#6B4CFF]', 'bg-[#14B8A6]', 'bg-[#F472B6]', 'bg-[#F59E0B]', 'bg-[#0EA5E9]', 'bg-[#22C55E]'] as const;
const O = MOTION.timeline.openEntry;

/** A stable colour per name, so an entry keeps the same avatar everywhere. */
export function avatarColour(name: string) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return AVATAR_COLOURS[Math.abs(hash) % AVATAR_COLOURS.length];
}

type Props = {
  name: string;
  subtitle?: string;
  /** Opens the entry; gets where the avatar was, so the entry page can glide it into its header. */
  onPress: (avatar?: Rect) => void;
  /** Copies the entry's password; omit when it has none. */
  onCopy?: () => void;
  /** Moves the entry to Trash: swipe on Android, a button on hover on the web, an action for screen readers. */
  onDelete?: () => void;
  /** saved: glows once, just added. updated: shimmers with an "Updated" badge, changed on another device. */
  highlight?: 'saved' | 'updated';
  /** Leaving the list after a delete: the text turns to cipher and the row fades. */
  leaving?: boolean;
  /** The entry open in the desktop detail pane: tinted, with an accent bar on the left. */
  selected?: boolean;
};

/** One entry in the vault list: initial, name and username, with copy-password on the row itself. */
export function EntryRow({ name, subtitle, onPress, onCopy, onDelete, highlight, leaving = false, selected = false }: Props) {
  const { color } = useTheme();
  const reduced = useReduced();
  const [hovered, setHovered] = useState(false);
  const avatar = useRef<View>(null);
  const lift = useSharedValue(0);
  const glow = useSharedValue(0);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!highlight || reduced) return;
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 450, easing: EASE.out }), withTiming(0, { duration: 450 })), highlight === 'saved' ? 1 : 2);
  }, [highlight, reduced, glow]);

  useEffect(() => {
    if (leaving) fade.value = withTiming(0, { duration: reduced ? MOTION.reducedFadeMs : MOTION.timeline.delete.rowOut, easing: EASE.out });
  }, [leaving, reduced, fade]);

  // The row lifts a little, then the entry opens and its avatar glides into the entry page's header.
  function open() {
    if (reduced) return onPress();
    lift.value = withTiming(1, { duration: O.lift, easing: EASE.out });
    let done = false;
    const go = (rect?: Rect) => {
      if (done) return;
      done = true;
      setTimeout(() => {
        onPress(rect);
        lift.value = 0;
      }, O.lift);
    };
    avatar.current?.measureInWindow((x, y, width, height) => go({ x, y, width, height }));
    setTimeout(() => go(), 50); // if measuring isn't available, open anyway
  }

  const rowStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateY: -O.liftPx * lift.value }, { scale: 1 + (O.liftScale - 1) * lift.value }],
  }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value * (highlight === 'saved' ? 0.9 : 0.5) }));

  const row = (
    <Animated.View style={rowStyle}>
      <View
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        className={`min-h-[72px] flex-row items-center gap-3 overflow-hidden rounded-card border pl-3.5 pr-2.5 ${selected ? 'border-accent bg-selected' : 'border-surface-edge bg-surface'}`}
      >
        {selected && <View className="absolute bottom-0 left-0 top-0 w-[3px] bg-accent" />}
        {highlight && (
          <Animated.View className="absolute inset-0 rounded-card border-2 border-accent bg-selected" style={[{ pointerEvents: 'none' }, glowStyle]} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityHint="Opens the entry"
          aria-selected={selected}
          accessibilityActions={onDelete ? [{ name: 'delete', label: 'Move to Trash' }] : undefined}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'delete' && onDelete?.()}
          onPress={open}
          className="flex-1 flex-row items-center gap-3 py-3"
        >
          <View ref={avatar} className={`size-11 items-center justify-center rounded-row ${avatarColour(name)}`}>
            <Text className="font-heading text-title text-white">{name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <View className="flex-1">
            {leaving ? (
              <CipherText text={name} mode="encrypt" stepMs={MOTION.cipher.hideStepMs} numberOfLines={1} className="font-heading text-body text-foreground" />
            ) : (
              <Text numberOfLines={1} className="font-heading text-body text-foreground">
                {name}
              </Text>
            )}
            {subtitle ? (
              <Text numberOfLines={1} className="font-body text-label text-muted">
                {subtitle}
              </Text>
            ) : null}
          </View>
          {highlight === 'updated' && (
            <View className="rounded-full bg-accent px-2.5 py-1">
              <Text className="font-heading text-caption text-on-accent">Updated</Text>
            </View>
          )}
        </Pressable>
        {onDelete && Platform.OS === 'web' && hovered && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Move ${name} to Trash`}
            onPress={onDelete}
            className="size-11 items-center justify-center rounded-full bg-danger-soft"
          >
            <Icon name="trash" color={color.danger} size={18} />
          </Pressable>
        )}
        {onCopy && <CopyButton label={`Copy password for ${name}`} onCopy={onCopy} />}
      </View>
    </Animated.View>
  );

  if (!onDelete || Platform.OS === 'web') return row;
  return (
    <ReanimatedSwipeable
      friction={2}
      rightThreshold={40}
      renderRightActions={() => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Move ${name} to Trash`}
          onPress={onDelete}
          className="ml-2 w-24 items-center justify-center gap-1 rounded-card bg-danger-soft"
        >
          <Icon name="trash" color={color.danger} size={20} />
          <Text className="font-heading text-caption text-danger">Delete</Text>
        </Pressable>
      )}
    >
      {row}
    </ReanimatedSwipeable>
  );
}

import { MOTION, REVEAL_MS } from '@rahasya/config';
import { CipherText, CountdownUnderline, useReduced } from '@rahasya/motion';
import { useEffect, useState } from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { Icon, type IconName } from '../icons';
import { stops, useTheme } from '../theme';
import { CopyButton } from './copy-button';

const MASK = '••••••••••••';
const C = MOTION.timeline.copy;

function IconButton({ label, icon, onPress, active = false }: { label: string; icon: IconName; onPress: () => void; active?: boolean }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className={`size-11 items-center justify-center rounded-full ${active ? 'bg-accent' : 'bg-soft'}`}
    >
      <Icon name={icon} color={active ? color.onAccent : color.accent} />
    </Pressable>
  );
}

type Shown = 'masked' | 'revealed' | 'hiding';

/**
 * A hidden value (password, PIN, card number). Masked as 12 dots whatever its length. The eye shows it for 20
 * seconds: the letters scramble and decrypt one by one, and an underline counts the time down; hiding scrambles
 * them back into dots. Copy works without ever showing it.
 */
export function SecretField({
  label,
  value,
  onCopy,
  onReveal,
  badge,
}: {
  label: string;
  value: string;
  onCopy: (value: string) => void;
  /** Called each time it is shown. */
  onReveal?: () => void;
  badge?: string;
}) {
  const { color } = useTheme();
  const reduced = useReduced();
  const [shown, setShown] = useState<Shown>('masked');
  const [flicker, setFlicker] = useState(0);
  const revealed = shown === 'revealed';

  useEffect(() => {
    if (!revealed) return;
    const hide = setTimeout(() => setShown('hiding'), REVEAL_MS);
    // Leaving the app hides it at once, without the animation, so it isn't on screen when the app comes back.
    const away = AppState.addEventListener('change', (state) => state !== 'active' && setShown('masked'));
    return () => {
      clearTimeout(hide);
      away.remove();
    };
  }, [revealed]);

  function copy() {
    onCopy(value);
    // The dots flicker through cipher and back, a sign that something secret was taken without being shown.
    if (!revealed && !reduced) setTimeout(() => setFlicker((n) => n + 1), C.flickerFrom);
  }

  const text = 'flex-1 py-3 font-mono text-body text-foreground';
  return (
    <View className="gap-1.5">
      <View className="flex-row items-center gap-2 px-1.5">
        <Text className="font-body text-label text-muted">{label}</Text>
        {badge && <Text className="overflow-hidden rounded-full bg-accent px-2 py-0.5 font-heading text-caption text-on-accent">{badge}</Text>}
      </View>
      <View className="overflow-hidden rounded-input border border-surface-edge bg-surface">
        <View className="min-h-14 flex-row items-center gap-1 pl-5 pr-1.5">
          {shown === 'revealed' && <CipherText selectable text={value} mode="decrypt" stepMs={MOTION.cipher.decryptStepMs} className={text} />}
          {shown === 'hiding' && (
            <CipherText text={value} mode="encrypt" stepMs={MOTION.cipher.hideStepMs} onDone={() => setShown('masked')} className={`${text} tracking-[3px]`} />
          )}
          {shown === 'masked' &&
            (flicker ? (
              <CipherText
                key={flicker}
                accessibilityLabel={`${label}, hidden`}
                text={MASK}
                mode="decrypt"
                stepMs={(C.flickerTo - C.flickerFrom) / MASK.length}
                className={`${text} tracking-[3px]`}
              />
            ) : (
              <Text accessibilityLabel={`${label}, hidden`} className={`${text} tracking-[3px]`}>
                {MASK}
              </Text>
            ))}
          <IconButton
            label={revealed ? `Hide ${label}` : `Show ${label}`}
            icon={revealed ? 'eyeOff' : 'eye'}
            onPress={() => {
              if (!revealed) onReveal?.();
              setShown(revealed ? 'hiding' : 'revealed');
            }}
            active={revealed}
          />
          <CopyButton label={`Copy ${label}`} onCopy={copy} />
        </View>
        {revealed && (
          <View className="px-5 pb-1.5">
            <CountdownUnderline durationMs={REVEAL_MS} colors={stops(color.accentGradient)} />
          </View>
        )}
      </View>
    </View>
  );
}

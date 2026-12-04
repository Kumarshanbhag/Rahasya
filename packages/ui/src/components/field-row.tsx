import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../icons';
import { useTheme } from '../theme';
import { TextField } from './text-field';

/** Anything else goes to the input, such as its keyboard or an error under it. */
type Props = Omit<ComponentProps<typeof TextField>, 'look' | 'labelExtra' | 'trailing' | 'editable'> & {
  /** same; edited (changing it back clears this); new (just added); removing (until saved, with Undo). */
  state: 'same' | 'edited' | 'new' | 'removing';
  required?: boolean;
  /** Marks the field for removal; required fields have no remove button. */
  onRemove?: () => void;
  onUndo?: () => void;
};

function Marker({ text, tone }: { text: string; tone: 'accent' | 'muted' | 'danger' }) {
  const look = { accent: 'bg-accent text-on-accent', muted: 'bg-soft text-muted', danger: 'bg-danger-soft text-danger' }[tone];
  return <Text className={`overflow-hidden rounded-full px-2 py-0.5 font-heading text-caption ${look}`}>{text}</Text>;
}

/** One field of an entry being edited, with what has happened to it so far. */
export function FieldRow({ label, state, required = false, onRemove, onUndo, ...input }: Props) {
  const { color } = useTheme();
  const removing = state === 'removing';
  return (
    <View className="gap-1.5">
      <TextField
        {...input}
        label={label}
        editable={!removing}
        look={state === 'new' ? 'dashed' : removing ? 'struck' : undefined}
        labelExtra={
          <View className="flex-row items-center gap-1.5">
            {required && <Marker text="Required" tone="muted" />}
            {state === 'edited' && <Marker text="Edited" tone="accent" />}
            {state === 'new' && <Marker text="New" tone="accent" />}
            {removing && <Marker text="Will be removed" tone="danger" />}
          </View>
        }
        trailing={
          !required && !removing && onRemove ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${label}`}
              onPress={onRemove}
              className="size-11 items-center justify-center rounded-full bg-danger-soft"
            >
              <Icon name="minus" color={color.danger} size={18} />
            </Pressable>
          ) : undefined
        }
      />
      {removing && onUndo && (
        <Pressable accessibilityRole="button" accessibilityLabel="Undo" onPress={onUndo} className="self-start px-1.5 py-1">
          <Text className="font-heading text-label text-accent">Undo</Text>
        </Pressable>
      )}
    </View>
  );
}

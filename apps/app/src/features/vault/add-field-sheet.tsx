import { Icon, useTheme } from '@rahasya/ui';
import { Pressable, Text, View } from 'react-native';
import { FIELD_TYPES, suggestionsFor } from './edit-draft';
import { type FieldKind, isHidden, type Template } from './entry';
import { Sheet } from './sheet';

type Props = {
  visible: boolean;
  template: Template;
  /** Labels of the fields the entry has now, so suggestions don't repeat them. */
  existing: string[];
  onPick: (label: string, kind: FieldKind) => void;
  onClose: () => void;
};

/** The button under an entry's fields, on both the new-entry and edit pages, that opens the sheet below. */
export function AddFieldButton({ onPress }: { onPress: () => void }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add field"
      onPress={onPress}
      className="min-h-14 flex-row items-center justify-center gap-2 rounded-input border border-surface-edge bg-soft"
    >
      <Icon name="plus" color={color.accent} size={18} />
      <Text className="font-heading text-label text-accent">Add field</Text>
    </Pressable>
  );
}

function Choice({ label, hidden, onPress }: { label: string; hidden: boolean; onPress: () => void }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${hidden ? 'hidden' : 'visible'}`}
      onPress={onPress}
      className="min-h-14 w-[48.5%] flex-row items-center gap-3 rounded-input border border-surface-edge bg-surface px-3.5 py-2.5"
    >
      <View className="size-8 items-center justify-center rounded-full bg-soft">
        <Icon name={hidden ? 'eyeOff' : 'eye'} color={color.accent} size={16} />
      </View>
      <View className="flex-1">
        <Text numberOfLines={1} className="font-heading text-label text-foreground">
          {label}
        </Text>
        <Text className="font-body text-caption text-muted">{hidden ? 'Hidden' : 'Visible'}</Text>
      </View>
    </Pressable>
  );
}

/**
 * Adding a field to an entry: the eight kinds of field, each marked hidden (masked, copied without showing) or
 * visible, and the extras people often add to this kind of entry.
 */
export function AddFieldSheet({ visible, template, existing, onPick, onClose }: Props) {
  const suggestions = suggestionsFor(template, existing);
  return (
    <Sheet visible={visible} title="Add field" onClose={onClose}>
      <View className="flex-row flex-wrap justify-between gap-y-2.5">
        {FIELD_TYPES.map((t) => (
          <Choice key={t.kind} label={t.label} hidden={t.hidden} onPress={() => onPick(t.label, t.kind)} />
        ))}
      </View>
      {suggestions.length > 0 && (
        <View className="gap-2.5">
          <Text className="font-heading text-label text-muted">Suggested for this entry</Text>
          <View className="flex-row flex-wrap justify-between gap-y-2.5">
            {suggestions.map((s) => (
              <Choice key={s.label} label={s.label} hidden={isHidden(s.kind)} onPress={() => onPick(s.label, s.kind)} />
            ))}
          </View>
        </View>
      )}
    </Sheet>
  );
}

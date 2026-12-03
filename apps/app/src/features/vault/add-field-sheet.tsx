import { FIELD_LABEL_MAX } from '@rahasya/config';
import { Button, Icon, TextField, useTheme } from '@rahasya/ui';
import { useState } from 'react';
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

/** Why a name can't be used for a new field, or nothing if it can. Names are compared ignoring case. */
export function fieldNameProblem(name: string, existing: string[]) {
  const trimmed = name.trim();
  if (!trimmed) return 'Give the field a name';
  if (trimmed.length > FIELD_LABEL_MAX) return `Use ${FIELD_LABEL_MAX} characters or fewer`;
  if (existing.some((l) => l.toLowerCase() === trimmed.toLowerCase())) return `This entry already has a field called ${trimmed}`;
  return undefined;
}

/**
 * Adding a field to an entry: the eight kinds of field, each marked hidden (masked, copied without showing) or
 * visible, and the extras people often add to this kind of entry. Picking a kind asks for the field's name, which
 * can be anything ("Locker code", "Office Wi-Fi"); a suggestion comes already named.
 */
export function AddFieldSheet({ visible, template, existing, onPick, onClose }: Props) {
  const suggestions = suggestionsFor(template, existing);
  const [naming, setNaming] = useState<{ kind: FieldKind; hidden: boolean }>();
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();

  const close = () => {
    setNaming(undefined);
    setError(undefined);
    onClose();
  };
  const startNaming = (kind: FieldKind, label: string, hidden: boolean) => {
    setNaming({ kind, hidden });
    setName(label);
    setError(undefined);
  };
  const add = () => {
    const problem = fieldNameProblem(name, existing);
    if (problem) return setError(problem);
    onPick(name.trim(), naming!.kind);
    setNaming(undefined);
  };

  if (naming) {
    return (
      <Sheet visible={visible} title="Name this field" onClose={close}>
        <TextField
          label="Field name"
          value={name}
          onChangeText={(v) => {
            setName(v);
            setError(undefined);
          }}
          error={error}
          hint={naming.hidden ? 'Hidden: masked, and copied without showing it.' : 'Visible: shown in full.'}
          autoCapitalize="sentences"
          autoFocus
          selectTextOnFocus
          maxLength={FIELD_LABEL_MAX}
          onSubmitEditing={add}
        />
        <Button title="Add this field" onPress={add} />
        <Button title="Back" variant="link" onPress={() => setNaming(undefined)} />
      </Sheet>
    );
  }

  return (
    <Sheet visible={visible} title="Add field" onClose={close}>
      <View className="flex-row flex-wrap justify-between gap-y-2.5">
        {FIELD_TYPES.map((t) => (
          <Choice key={t.kind} label={t.label} hidden={t.hidden} onPress={() => startNaming(t.kind, t.label, t.hidden)} />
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

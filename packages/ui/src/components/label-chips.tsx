import { Pressable, Text, View } from 'react-native';

type Props = {
  labels: { id: string; name: string }[];
  selected: string[];
  onToggle: (id: string) => void;
  /** When given, a dashed "New label" chip comes last. */
  onAdd?: () => void;
};

/** Labels as chips that switch on and off: filtering the vault, or choosing an entry's labels. */
export function LabelChips({ labels, selected, onToggle, onAdd }: Props) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {labels.map((label) => {
        const checked = selected.includes(label.id);
        return (
          <Pressable
            key={label.id}
            accessibilityRole="checkbox"
            accessibilityLabel={label.name}
            aria-checked={checked}
            onPress={() => onToggle(label.id)}
            className={`min-h-11 justify-center rounded-full px-4 ${checked ? 'bg-accent' : 'border border-surface-edge bg-soft'}`}
          >
            <Text className={`font-heading text-label ${checked ? 'text-on-accent' : 'text-foreground'}`}>{label.name}</Text>
          </Pressable>
        );
      })}
      {onAdd && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="New label"
          onPress={onAdd}
          className="min-h-11 justify-center rounded-full border border-dashed border-accent px-4"
        >
          <Text className="font-heading text-label text-accent">+ New label</Text>
        </Pressable>
      )}
    </View>
  );
}

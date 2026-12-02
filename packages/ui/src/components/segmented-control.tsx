import { Pressable, Text, View } from 'react-native';

type Props<T extends string> = {
  /** Read by screen readers for the group, for example "Appearance". */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** A pill of mutually exclusive choices, such as Light, Dark and Auto. Each choice is a radio button. */
export function SegmentedControl<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} className="flex-row rounded-full border border-surface-edge bg-soft p-1">
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            aria-checked={checked}
            onPress={() => onChange(option.value)}
            className={`min-h-10 flex-1 items-center justify-center rounded-full px-3 ${checked ? 'bg-accent' : ''}`}
          >
            <Text className={`font-heading text-label ${checked ? 'text-on-accent' : 'text-foreground'}`}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

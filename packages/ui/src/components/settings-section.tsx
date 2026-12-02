import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../icons';
import { useTheme } from '../theme';

/** A titled glass card holding settings rows, separated by thin dividers. */
export function SettingsSection({ title, children }: { title: string; children: ReactNode }) {
  const rows = Children.toArray(children);
  return (
    <View className="gap-2">
      <Text accessibilityRole="header" className="px-1.5 font-heading text-label text-muted">
        {title}
      </Text>
      <View className="overflow-hidden rounded-card border border-surface-edge bg-surface">
        {rows.map((row, i) => (
          <Fragment key={i}>
            {i > 0 && <View className="mx-4 h-px bg-surface-edge" />}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type RowProps = {
  label: string;
  /** Short state shown on the right, such as "On" or "This device". */
  detail?: string;
  /** Makes the row a button that opens something, with a chevron. */
  onPress?: () => void;
  /** Anything shown under the label instead of a detail, such as an email or a control. */
  children?: ReactNode;
};

export function SettingsRow({ label, detail, onPress, children }: RowProps) {
  const { color } = useTheme();
  const body = (
    <View className="min-h-14 flex-row items-center gap-3 px-4 py-3">
      <View className="flex-1 gap-1">
        <Text className="font-heading text-body text-foreground">{label}</Text>
        {children}
      </View>
      {detail !== undefined && <Text className="font-body text-label text-muted">{detail}</Text>}
      {onPress && <Icon name="next" color={color.muted} size={18} />}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={detail ? `${label}, ${detail}` : label} onPress={onPress}>
      {body}
    </Pressable>
  );
}

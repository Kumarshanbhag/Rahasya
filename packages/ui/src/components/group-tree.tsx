import { space } from '@rahasya/tokens';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Icon } from '../icons';
import { useTheme } from '../theme';
import { avatarColour } from './entry-row';

/** A group as the tree draws it: its name, how many entries it holds (with its subgroups'), and its subgroups. */
export type TreeGroup = { id: string; name: string; count: number; children: TreeGroup[] };

type Props = {
  groups: TreeGroup[];
  selectedId?: string | null;
  onSelect: (id: string) => void;
  /** When given, each group gets an edit button (rename, add a subgroup, delete). */
  onEdit?: (id: string) => void;
};

/** The ids of the groups above this one, so the tree can open the way to it. */
function parentsOf(groups: TreeGroup[], id: string, above: string[] = []): string[] | null {
  for (const g of groups) {
    if (g.id === id) return above;
    const found = parentsOf(g.children, id, [...above, g.id]);
    if (found) return found;
  }
  return null;
}

/**
 * Groups nested up to three levels, each with a colour dot and its entry count. Groups with subgroups open and
 * close from a chevron; the chosen group is tinted, and the way to it starts open.
 */
export function GroupTree({ groups, selectedId, onSelect, onEdit }: Props) {
  const { color } = useTheme();
  const [open, setOpen] = useState(() => new Set(selectedId ? (parentsOf(groups, selectedId) ?? []) : []));
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const rows = (list: TreeGroup[], depth: number) =>
    list.map((g) => {
      const selected = g.id === selectedId;
      const expanded = open.has(g.id);
      return (
        <View key={g.id}>
          <View className={`min-h-11 flex-row items-center rounded-row pr-1 ${selected ? 'bg-soft' : ''}`} style={{ paddingLeft: (depth - 1) * space[4] }}>
            {g.children.length ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${g.name}`}
                onPress={() => toggle(g.id)}
                className="size-11 items-center justify-center"
              >
                <View style={{ transform: [{ rotate: expanded ? '90deg' : '0deg' }] }}>
                  <Icon name="next" color={color.muted} size={16} />
                </View>
              </Pressable>
            ) : (
              <View className="w-11" />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${g.name}, ${g.count} ${g.count === 1 ? 'entry' : 'entries'}`}
              aria-selected={selected}
              onPress={() => onSelect(g.id)}
              className="min-h-11 flex-1 flex-row items-center gap-3"
            >
              <View className={`size-2.5 rounded-full ${avatarColour(g.name)}`} />
              <Text numberOfLines={1} className={`flex-1 font-heading text-body ${selected ? 'text-accent' : 'text-foreground'}`}>
                {g.name}
              </Text>
              <Text className="font-body text-label text-muted">{g.count}</Text>
            </Pressable>
            {onEdit && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Edit ${g.name}`}
                onPress={() => onEdit(g.id)}
                className="size-11 items-center justify-center"
              >
                <Icon name="more" color={color.muted} />
              </Pressable>
            )}
          </View>
          {expanded && rows(g.children, depth + 1)}
        </View>
      );
    });

  return <View>{rows(groups, 1)}</View>;
}

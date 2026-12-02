import { Button, GroupTree, Icon, LabelChips, useTheme } from '@rahasya/ui';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useVault } from '@/features/vault';
import { groupPath, groupTree } from './groups';
import { Sheet } from './sheet';

type Props = {
  groupId: string | null;
  labelIds: string[];
  onGroup: (id: string | null) => void;
  onLabels: (ids: string[]) => void;
};

/**
 * Where an entry is filed while adding or editing it: its group, picked from a sheet with the group tree, and its
 * labels as chips. Labels show only once some exist; they are created from the group drawer.
 */
export function PlacementFields({ groupId, labelIds, onGroup, onLabels }: Props) {
  const { color } = useTheme();
  const entries = useVault((s) => s.entries);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  const [picking, setPicking] = useState(false);
  const tree = useMemo(() => groupTree(groups, entries, 'name-asc'), [groups, entries]);
  const labelList = useMemo(() => Object.values(labels).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), [labels]);
  const path = groupPath(groups, groupId).join(' › ') || 'No group';

  function choose(id: string | null) {
    onGroup(id);
    setPicking(false);
  }

  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text className="px-1.5 font-body text-label text-muted">Group</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Group: ${path}`}
          onPress={() => setPicking(true)}
          className="min-h-14 flex-row items-center justify-between rounded-input border border-surface-edge bg-surface px-5"
        >
          <Text className={`font-body text-body ${groupId ? 'text-foreground' : 'text-muted'}`}>{path}</Text>
          <Icon name="next" color={color.muted} size={18} />
        </Pressable>
      </View>

      {labelList.length > 0 && (
        <View className="gap-2">
          <Text className="px-1.5 font-body text-label text-muted">Labels</Text>
          <LabelChips
            labels={labelList}
            selected={labelIds}
            onToggle={(id) => onLabels(labelIds.includes(id) ? labelIds.filter((l) => l !== id) : [...labelIds, id])}
          />
        </View>
      )}

      <Sheet visible={picking} title="Choose a group" onClose={() => setPicking(false)}>
        <ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="No group"
            aria-selected={!groupId}
            onPress={() => choose(null)}
            className={`min-h-11 flex-row items-center rounded-row pl-11 ${groupId ? '' : 'bg-soft'}`}
          >
            <Text className={`font-heading text-body ${groupId ? 'text-foreground' : 'text-accent'}`}>No group</Text>
          </Pressable>
          {tree.length ? (
            <GroupTree groups={tree} selectedId={groupId} onSelect={choose} />
          ) : (
            <Text className="px-3 py-2 font-body text-label text-muted">No groups yet. Add them from the menu on your vault.</Text>
          )}
        </ScrollView>
        <Button title="Cancel" variant="secondary" onPress={() => setPicking(false)} />
      </Sheet>
    </View>
  );
}

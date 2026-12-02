import { GROUP_MAX_DEPTH, MOTION } from '@rahasya/config';
import { useReduced } from '@rahasya/motion';
import { size } from '@rahasya/tokens';
import { GroupTree, Icon, LabelChips, useTheme } from '@rahasya/ui';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVault } from '@/features/vault';
import { groupDepth, groupTree, withSubgroups } from './groups';
import { useLabelFilter } from './label-filter';
import { NameSheet } from './name-sheet';
import type { SortOrder } from './vault-list';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** The group the vault list is showing, if any. */
  groupId?: string;
  /** The vault list's order, which the groups follow too. */
  sort: SortOrder;
};

type Sheet =
  | { kind: 'new-group'; parentId: string | null }
  | { kind: 'group'; id: string }
  | { kind: 'delete-group'; id: string }
  | { kind: 'new-label' }
  | { kind: 'label'; id: string }
  | { kind: 'delete-label'; id: string };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The group drawer: a panel from the left with every entry, the groups (up to three levels, each with its count),
 * the labels to filter by, and Trash. Choosing a group shows only its entries and closes the drawer; labels switch
 * on and off without closing it.
 * TODO(spec): the spec has no screen for creating, renaming or deleting groups and labels; until it does, the
 * drawer's Edit mode offers them.
 */
export function GroupDrawer({ visible, onClose, groupId, sort }: Props) {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReduced();
  const entries = useVault((s) => s.entries);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  const addGroup = useVault((s) => s.addGroup);
  const renameGroup = useVault((s) => s.renameGroup);
  const deleteGroup = useVault((s) => s.deleteGroup);
  const addLabel = useVault((s) => s.addLabel);
  const renameLabel = useVault((s) => s.renameLabel);
  const deleteLabel = useVault((s) => s.deleteLabel);
  const selectedLabels = useLabelFilter((s) => s.selected);
  const toggleLabel = useLabelFilter((s) => s.toggle);
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);

  const tree = useMemo(() => groupTree(groups, entries, sort), [groups, entries, sort]);
  const labelList = useMemo(() => Object.values(labels).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), [labels]);
  const all = Object.values(entries).filter((e) => !e.deletedAt).length;
  const inTrash = Object.values(entries).length - all;

  const shown = useSharedValue(0);
  useEffect(() => {
    if (!visible) {
      shown.value = 0;
      return;
    }
    shown.value = reduced ? withTiming(1, { duration: MOTION.reducedFadeMs }) : withSpring(1, { duration: MOTION.drawer.springMs, dampingRatio: 0.85 });
  }, [visible, reduced, shown]);
  const panelStyle = useAnimatedStyle(() => (reduced ? { opacity: shown.value } : { transform: [{ translateX: (shown.value - 1) * size.drawer }] }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.value }));

  /** Opens a group (or every entry, for null) in the vault list and closes the drawer. */
  function show(id: string | null) {
    onClose();
    if (id === (groupId ?? null)) return;
    if (id === null) return router.canGoBack() ? router.back() : router.replace('/');
    return groupId ? router.replace(`/group/${id}`) : router.push(`/group/${id}`);
  }

  const done = () => setSheet(null);

  function sheetFor(s: Sheet) {
    switch (s.kind) {
      case 'new-group':
        return (
          <NameSheet
            title={s.parentId ? `New group in ${groups[s.parentId]?.name}` : 'New group'}
            name=""
            submit={{ label: 'Add group', onPress: (name) => addGroup(name, s.parentId).then(done) }}
            onClose={done}
          />
        );
      case 'group': {
        const group = groups[s.id]!;
        const canNest = groupDepth(groups, s.id) < GROUP_MAX_DEPTH;
        return (
          <NameSheet
            title={`Edit ${group.name}`}
            name={group.name}
            submit={{ label: 'Save', onPress: (name) => renameGroup(s.id, name).then(done) }}
            actions={[
              ...(canNest ? [{ label: 'New subgroup', onPress: () => setSheet({ kind: 'new-group', parentId: s.id }) }] : []),
              { label: 'Delete group', danger: true, onPress: () => setSheet({ kind: 'delete-group', id: s.id }) },
            ]}
            onClose={done}
          />
        );
      }
      case 'delete-group': {
        const group = groups[s.id]!;
        const gone = withSubgroups(groups, s.id);
        const inside = gone.size - 1;
        const held = Object.values(entries).filter((e) => !e.deletedAt && e.groupId && gone.has(e.groupId)).length;
        const question = inside ? `Delete ${group.name} and the ${plural(inside, 'group', 'groups')} inside it?` : `Delete ${group.name}?`;
        const kept = held ? ` The ${plural(held, 'entry', 'entries')} in ${inside ? 'them' : 'it'} ${held === 1 ? 'stays' : 'stay'} in your vault.` : '';
        return (
          <NameSheet
            title="Delete group"
            message={question + kept}
            submit={{
              label: 'Delete',
              danger: true,
              onPress: async () => {
                await deleteGroup(s.id);
                done();
                // The list was showing this group (or one inside it); it no longer exists.
                if (groupId && gone.has(groupId)) show(null);
              },
            }}
            onClose={done}
          />
        );
      }
      case 'new-label':
        return <NameSheet title="New label" name="" submit={{ label: 'Add label', onPress: (name) => addLabel(name).then(done) }} onClose={done} />;
      case 'label': {
        const label = labels[s.id]!;
        return (
          <NameSheet
            title={`Edit ${label.name}`}
            name={label.name}
            submit={{ label: 'Save', onPress: (name) => renameLabel(s.id, name).then(done) }}
            actions={[{ label: 'Delete label', danger: true, onPress: () => setSheet({ kind: 'delete-label', id: s.id }) }]}
            onClose={done}
          />
        );
      }
      case 'delete-label':
        return (
          <NameSheet
            title="Delete label"
            message={`Delete ${labels[s.id]?.name}? Entries with it stay in your vault.`}
            submit={{ label: 'Delete', danger: true, onPress: () => deleteLabel(s.id).then(done) }}
            onClose={done}
          />
        );
    }
  }

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[{ flex: 1 }, scrimStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close groups" onPress={onClose} className="flex-1 bg-black/50" />
      </Animated.View>
      <Animated.View
        className="absolute bottom-0 left-0 top-0 max-w-[85%] rounded-r-drawer border-r border-surface-edge bg-background"
        style={[{ width: size.drawer, paddingTop: insets.top, paddingBottom: insets.bottom }, panelStyle]}
      >
        <ScrollView contentContainerClassName="gap-5 px-4 py-6">
          <View className="flex-row items-center justify-between pl-2">
            <Text accessibilityRole="header" className="font-heading text-title text-foreground">
              Groups
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editing ? 'Done editing' : 'Edit groups and labels'}
              onPress={() => setEditing((e) => !e)}
              className="min-h-11 justify-center px-3"
            >
              <Text className="font-heading text-label text-accent">{editing ? 'Done' : 'Edit'}</Text>
            </Pressable>
          </View>

          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`All items, ${plural(all, 'entry', 'entries')}`}
              aria-selected={!groupId}
              onPress={() => show(null)}
              className={`min-h-11 flex-row items-center gap-3 rounded-row pl-3 pr-2 ${groupId ? '' : 'bg-soft'}`}
            >
              <Icon name="menu" color={groupId ? color.muted : color.accent} size={18} />
              <Text className={`flex-1 font-heading text-body ${groupId ? 'text-foreground' : 'text-accent'}`}>All items</Text>
              <Text className="font-body text-label text-muted">{all}</Text>
            </Pressable>
            <GroupTree groups={tree} selectedId={groupId} onSelect={show} onEdit={editing ? (id) => setSheet({ kind: 'group', id }) : undefined} />
            {editing && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New group"
                onPress={() => setSheet({ kind: 'new-group', parentId: null })}
                className="mt-2 min-h-11 items-center justify-center rounded-full border border-dashed border-accent"
              >
                <Text className="font-heading text-label text-accent">+ New group</Text>
              </Pressable>
            )}
            {!tree.length && !editing && <Text className="px-3 py-2 font-body text-label text-muted">No groups yet. Tap Edit to add one.</Text>}
          </View>

          {(labelList.length > 0 || editing) && (
            <View className="gap-3">
              <Text className="pl-2 font-heading text-label text-muted">Labels</Text>
              <LabelChips
                labels={labelList}
                selected={editing ? [] : selectedLabels}
                onToggle={editing ? (id) => setSheet({ kind: 'label', id }) : toggleLabel}
                onAdd={editing ? () => setSheet({ kind: 'new-label' }) : undefined}
              />
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Trash, ${plural(inTrash, 'entry', 'entries')}`}
            onPress={() => {
              onClose();
              router.push('/trash');
            }}
            className="min-h-11 flex-row items-center gap-3 rounded-row pl-3 pr-2"
          >
            <Icon name="trash" color={color.muted} size={18} />
            <Text className="flex-1 font-heading text-body text-foreground">Trash</Text>
            <Text className="font-body text-label text-muted">{inTrash}</Text>
          </Pressable>
        </ScrollView>
      </Animated.View>
      {sheet && <View key={JSON.stringify(sheet)}>{sheetFor(sheet)}</View>}
    </Modal>
  );
}

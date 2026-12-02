import { size } from '@rahasya/tokens';
import { Aurora, GlassOrb, GroupTree, Icon, type IconName, LabelChips, Pane, useTheme } from '@rahasya/ui';
import { type Href, router } from 'expo-router';
import { type ReactNode, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSession } from '@/features/session';
import { lockVault } from '@/features/session/auto-lock';
import { useVault } from '@/features/vault';
import { GroupDrawer } from '@/features/vault/group-drawer';
import { groupTree } from '@/features/vault/groups';
import { useLabelFilter } from '@/features/vault/label-filter';
import { useDesktop } from '@/lib/use-desktop';
import { searchField, useDesktopSearch } from './desktop-search';

export type Section = 'vault' | 'favourites' | 'health' | 'generator' | 'settings';

const NAV: { section: Section; label: string; icon: IconName; href: Href }[] = [
  { section: 'vault', label: 'All items', icon: 'home', href: '/' },
  { section: 'favourites', label: 'Favourites', icon: 'star', href: '/?show=favourites' },
  { section: 'health', label: 'Security health', icon: 'shield', href: '/health' },
  { section: 'generator', label: 'Generator', icon: 'refresh', href: '/generator' },
  { section: 'settings', label: 'Settings', icon: 'settings', href: '/settings' },
];

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

function NavItem({ label, icon, selected, compact, onPress }: { label: string; icon: IconName; selected: boolean; compact: boolean; onPress: () => void }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-selected={selected}
      onPress={onPress}
      className={`min-h-11 flex-row items-center gap-3 rounded-row ${compact ? 'justify-center' : 'px-3'} ${selected ? 'bg-soft' : ''}`}
    >
      <Icon name={icon} color={selected ? color.accent : color.muted} size={18} />
      {!compact && <Text className={`font-heading text-body ${selected ? 'text-accent' : 'text-foreground'}`}>{label}</Text>}
    </Pressable>
  );
}

/**
 * The desktop sidebar: search, the main sections, the groups and labels, and the account with its Lock button.
 * In a narrower window it shrinks to icons; groups and labels then open in the drawer.
 */
function Sidebar({ section, groupId }: { section: Section; groupId?: string }) {
  const { color } = useTheme();
  const compact = useDesktop() === 'compact';
  const email = useSession((s) => s.email);
  const entries = useVault((s) => s.entries);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  const chosenLabels = useLabelFilter((s) => s.selected);
  const toggleLabel = useLabelFilter((s) => s.toggle);
  const query = useDesktopSearch((s) => s.query);
  const setQuery = useDesktopSearch((s) => s.setQuery);
  const [drawer, setDrawer] = useState(false);
  const tree = useMemo(() => groupTree(groups, entries, 'name-asc'), [groups, entries]);
  const labelList = useMemo(() => Object.values(labels).sort(byName), [labels]);
  const inVault = section === 'vault' || section === 'favourites';

  return (
    <View className="border-r border-surface-edge" style={{ width: compact ? size.sidebarCompact : size.sidebar }}>
      <ScrollView contentContainerClassName={`gap-5 py-6 ${compact ? 'items-center px-2' : 'px-4'}`}>
        <View className="flex-row items-center gap-3 px-1">
          <GlassOrb size={36} />
          {!compact && <Text className="font-heading text-title text-foreground">Rahasya</Text>}
        </View>

        {!compact && (
          <View className="min-h-11 flex-row items-center gap-2 rounded-full border border-surface-edge bg-surface px-3">
            <Icon name="search" color={color.muted} size={16} />
            <TextInput
              ref={(field) => {
                searchField.current = field;
              }}
              accessibilityLabel="Search"
              placeholder="Search"
              placeholderTextColor={color.muted}
              value={query}
              onChangeText={(text) => {
                setQuery(text);
                if (!inVault) router.replace('/');
              }}
              autoCapitalize="none"
              autoCorrect={false}
              className="min-h-11 flex-1 font-body text-label text-foreground"
            />
            <Text numberOfLines={1} className="shrink-0 font-body text-caption text-muted">
              Ctrl K
            </Text>
          </View>
        )}

        <View className={compact ? 'w-full gap-1' : 'gap-1'}>
          {NAV.map((item) => (
            <NavItem
              key={item.section}
              label={item.label}
              icon={item.icon}
              compact={compact}
              selected={item.section === section && !groupId}
              onPress={() => router.replace(item.href)}
            />
          ))}
          {compact && <NavItem label="Groups and labels" icon="menu" compact selected={!!groupId} onPress={() => setDrawer(true)} />}
        </View>

        {!compact && (
          <View className="gap-1">
            <View className="flex-row items-center justify-between pl-3">
              <Text className="font-heading text-label text-muted">Groups</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Edit groups and labels"
                onPress={() => setDrawer(true)}
                className="min-h-9 justify-center px-3"
              >
                <Text className="font-heading text-caption text-accent">Edit</Text>
              </Pressable>
            </View>
            {tree.length ? (
              <GroupTree groups={tree} selectedId={groupId} onSelect={(id) => router.replace(`/group/${id}`)} />
            ) : (
              <Text className="px-3 font-body text-caption text-muted">No groups yet</Text>
            )}
          </View>
        )}

        {!compact && labelList.length > 0 && (
          <View className="gap-2">
            <Text className="pl-3 font-heading text-label text-muted">Labels</Text>
            <LabelChips labels={labelList} selected={chosenLabels} onToggle={toggleLabel} />
          </View>
        )}
      </ScrollView>

      <View className={`flex-row items-center gap-2 border-t border-surface-edge py-3 ${compact ? 'justify-center' : 'px-4'}`}>
        {!compact && (
          <Text numberOfLines={1} className="flex-1 font-body text-label text-muted">
            {email}
          </Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Lock"
          onPress={lockVault}
          className="size-11 items-center justify-center rounded-full border border-surface-edge bg-soft"
        >
          <Icon name="lock" color={color.accent} size={18} />
        </Pressable>
      </View>

      <GroupDrawer visible={drawer} onClose={() => setDrawer(false)} groupId={groupId} sort="name-asc" />
    </View>
  );
}

/**
 * The desktop window: the sidebar on the left and the open section beside it. A page given as `children` renders
 * as a pane, so it skips its own phone background and margins.
 * TODO(spec): the panes rising one after another as the vault opens, and the unlock opening into all three panes,
 * aren't built; the desktop shows its panes straight away.
 */
export function DesktopShell({ section, groupId, children }: { section: Section; groupId?: string; children: ReactNode }) {
  return (
    <View className="flex-1 flex-row bg-background">
      <Aurora />
      <Sidebar section={section} groupId={groupId} />
      <View className="flex-1">
        <Pane>{children}</Pane>
      </View>
    </View>
  );
}

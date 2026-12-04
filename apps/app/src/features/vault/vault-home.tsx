import { EVENT, track } from '@rahasya/analytics';
import { BACKUP, MOTION } from '@rahasya/config';
import { leave, Rise, showToast, SyncIndicator, take, VaultIris } from '@rahasya/motion';
import { Button, EntryRow, GlassOrb, Icon, LabelChips, Screen, useTheme } from '@rahasya/ui';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '@/features/session';
import { useVault } from '@/features/vault';
import { copySecret } from '@/lib/clipboard';
import { entryAsText, subtitle } from './entry';
import { GroupDrawer } from './group-drawer';
import { groupPath, withSubgroups } from './groups';
import { useLabelFilter } from './label-filter';
import { SORT_LABELS, type SortOrder, visibleEntries } from './vault-list';

const SORT_ORDER: SortOrder[] = ['name-asc', 'name-desc', 'newest', 'oldest'];
const D = MOTION.timeline.delete;

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function HeaderButton({ label, icon, onPress }: { label: string; icon: 'plus' | 'lock' | 'refresh' | 'menu'; onPress: () => void }) {
  const { color } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="size-11 items-center justify-center rounded-full border border-surface-edge bg-soft"
    >
      <Icon name={icon} color={color.accent} />
    </Pressable>
  );
}

const TABS = [
  { label: 'Vault', icon: 'home', href: null },
  { label: 'Generator', icon: 'refresh', href: '/generator' },
  { label: 'Health', icon: 'shield', href: '/health' },
  { label: 'Settings', icon: 'settings', href: '/settings' },
] as const;

/** The floating bar along the bottom of the vault: the vault itself, the generator, security health and Settings. */
function NavBar() {
  const { color } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      className="absolute flex-row self-center rounded-full border border-surface-edge bg-surface p-1.5"
      style={{ bottom: insets.bottom + 16 }}
    >
      {TABS.map((tab) => {
        const selected = tab.href === null;
        return (
          <Pressable
            key={tab.label}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            aria-selected={selected}
            onPress={() => tab.href && router.push(tab.href)}
            className={`min-h-12 flex-row items-center gap-2 rounded-full px-4 ${selected ? 'bg-accent' : ''}`}
          >
            <Icon name={tab.icon} color={selected ? color.onAccent : color.muted} size={18} />
            {selected && <Text className="font-heading text-label text-on-accent">{tab.label}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

/** A backup is due once the last one (or none at all) is older than the reminder period, unless snoozed. */
export const backupDue = (lastAt: string | undefined, snoozedUntil: number | undefined, now = Date.now()) =>
  (!snoozedUntil || now >= snoozedUntil) && (!lastAt || now - Date.parse(lastAt) >= BACKUP.remindAfterMs);

/**
 * The open vault: every entry, searchable and sorted, with each password one tap away from the list. Opening the
 * screen reads the vault from the phone; pulling down reads it again. Entries changed by an update from a backup
 * are marked; one just saved glows; one moved to Trash leaves with Undo. A reminder appears when the last backup
 * is a month old.
 * The menu opens the group drawer; with a group chosen, the list shows that group and the groups inside it.
 */
export function VaultHome({ groupId }: { groupId?: string }) {
  const { color } = useTheme();
  const lastBackup = useSession((s) => s.lastBackup);
  const snoozedUntil = useSession((s) => s.backupSnoozedUntil);
  const snooze = useSession((s) => s.snoozeBackupReminder);
  const lock = useSession((s) => s.lock);
  const entries = useVault((s) => s.entries);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  const chosenLabels = useLabelFilter((s) => s.selected);
  const toggleLabel = useLabelFilter((s) => s.toggle);
  const [drawer, setDrawer] = useState(false);
  const sync = useVault((s) => s.sync);
  const trash = useVault((s) => s.trash);
  const restore = useVault((s) => s.restore);
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortOrder>('name-asc');
  const [syncState, setSyncState] = useState<'idle' | 'syncing' | 'done'>('idle');
  const [error, setError] = useState<string>();
  const [closing, setClosing] = useState(false);
  // Where unlocking happened: the vault opens from there. Read once, when the vault first appears.
  const [arriveFrom] = useState(() => take('unlockedFrom'));
  const [savedId, setSavedId] = useState<string>();
  const [leaving, setLeaving] = useState<Set<string>>(() => new Set());
  const [updated, setUpdated] = useState<Set<string>>(() => new Set());
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  // Entries leaving the list stay in it, marked, until their exit has played.
  const list = useMemo(() => {
    const shown = Object.fromEntries(Object.entries(entries).map(([id, e]) => [id, leaving.has(id) ? { ...e, deletedAt: null } : e]));
    const within = groupId && groups[groupId] ? withSubgroups(groups, groupId) : undefined;
    // A label deleted on another device may still be chosen here; it no longer filters anything.
    const labelIds = chosenLabels.filter((l) => labels[l]);
    return visibleEntries(shown, { search, sort, within, labelIds });
  }, [entries, groups, labels, chosenLabels, groupId, leaving, search, sort]);
  const labelList = useMemo(() => Object.values(labels).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })), [labels]);

  const refresh = useCallback(
    async (visible: boolean) => {
      if (visible) setSyncState('syncing');
      const before = new Map(Object.values(entriesRef.current).map((e) => [e.id, e.revision]));
      try {
        await sync();
        setError(undefined);
        // Entries this device already had, now at a newer revision: changed on another device.
        const changed = Object.values(entriesRef.current).filter((e) => before.has(e.id) && before.get(e.id)! < e.revision && !e.deletedAt);
        if (changed.length) {
          setUpdated(new Set(changed.map((e) => e.id)));
          setTimeout(() => setUpdated(new Set()), MOTION.timeline.sync.total);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        if (visible) setSyncState('done');
      }
    },
    [sync],
  );

  useEffect(() => {
    refresh(false);
  }, [refresh]);

  // Counted once each time the backup reminder appears.
  const reminderShown = backupDue(lastBackup?.at, snoozedUntil) && Object.values(entries).some((e) => !e.deletedAt);
  useEffect(() => {
    if (reminderShown) track(EVENT.BACKUP_REMINDER, { action: 'shown' });
  }, [reminderShown]);

  useEffect(() => {
    if (!savedId) return;
    const stop = setTimeout(() => setSavedId(undefined), 1500);
    return () => clearTimeout(stop);
  }, [savedId]);

  const removeWithUndo = useCallback(
    (id: string, name: string) => {
      setLeaving((s) => new Set(s).add(id));
      setTimeout(() => setLeaving((s) => (s.delete(id), new Set(s))), D.rowOut);
      showToast(`Moved ${name} to Trash`, {
        durationMs: D.undoMs,
        action: { label: 'Undo', onPress: () => restore(id).catch((e: Error) => setError(e.message)) },
      });
    },
    [restore],
  );

  // Coming back from another page (this screen stays mounted underneath): an entry just saved glows, one just
  // trashed from its own page leaves the list with Undo.
  useFocusEffect(
    useCallback(() => {
      const saved = take('saved');
      if (saved) setSavedId(saved.id);
      const trashed = take('trashed');
      if (trashed) removeWithUndo(trashed.id, trashed.name);
    }, [removeWithUndo]),
  );

  async function deleteEntry(id: string, name: string) {
    try {
      await trash(id);
      removeWithUndo(id, name);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // The vault closes in a circle, then locks; the unlock screen shows the orb and "Locked".
  function closed() {
    lock();
    leave('locked', true);
    router.replace('/unlock');
  }

  // The group was deleted (here or on another device): back to every entry.
  if (groupId && !groups[groupId]) return <Redirect href="/" />;

  const isEmpty = Object.values(entries).every((e) => e.deletedAt && !leaving.has(e.id));
  const groupName = groupId ? groups[groupId]!.name : undefined;
  const emptyMessage = search.trim() ? `No matches for '${search.trim()}'` : groupName ? `Nothing in ${groupName} yet` : 'No entries with these labels';
  const riseDelay = arriveFrom ? MOTION.timeline.unlock.rise - MOTION.timeline.unlock.close : 0;

  return (
    <VaultIris arriveFrom={arriveFrom} closing={closing} onClosed={closed} orb={<GlassOrb />} colors={color.accentGradient}>
      <Screen layout="list">
        <Rise delayMs={riseDelay} className="flex-row items-start justify-between gap-2">
          <HeaderButton label="Groups" icon="menu" onPress={() => setDrawer(true)} />
          {groupId ? (
            <View className="min-h-11 flex-1 justify-center">
              {groupPath(groups, groupId).length > 1 && (
                <Text numberOfLines={1} className="font-body text-label text-muted">
                  {groupPath(groups, groupId).slice(0, -1).join(' › ')}
                </Text>
              )}
              <Text accessibilityRole="header" numberOfLines={1} className="font-heading text-title text-foreground">
                {groupName}
              </Text>
            </View>
          ) : (
            <View className="flex-1">
              <Text className="font-body text-label text-muted">{greeting(new Date().getHours())}</Text>
              <Text numberOfLines={1} className="font-heading text-title text-foreground">
                Your vault
              </Text>
            </View>
          )}
          <HeaderButton label="Add entry" icon="plus" onPress={() => router.push(groupId ? `/entry/new?group=${groupId}` : '/entry/new')} />
          <HeaderButton label="Lock" icon="lock" onPress={() => setClosing(true)} />
        </Rise>

        <SyncIndicator
          state={syncState}
          orb={<GlassOrb size={40} />}
          check={<Icon name="check" color={color.success} size={22} />}
          colors={color.accentGradient}
          onHidden={() => setSyncState('idle')}
        />

        {!isEmpty && backupDue(lastBackup?.at, snoozedUntil) && (
          <View className="mt-4 gap-3 rounded-card border border-warning bg-soft p-4">
            <Text className="font-body text-label text-foreground">
              {lastBackup
                ? `Your last backup was on ${new Date(lastBackup.at).toLocaleDateString()}. Back up so a lost phone doesn't mean lost passwords.`
                : 'Your vault isn’t backed up yet. Back up so a lost phone doesn’t mean lost passwords.'}
            </Text>
            <View className="flex-row gap-4">
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  track(EVENT.BACKUP_REMINDER, { action: 'backed up' });
                  router.push('/settings/backup');
                }}
                className="min-h-11 justify-center"
              >
                <Text className="font-heading text-label text-accent">Back up now</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  track(EVENT.BACKUP_REMINDER, { action: 'snoozed' });
                  snooze();
                }}
                className="min-h-11 justify-center"
              >
                <Text className="font-heading text-label text-muted">Remind me later</Text>
              </Pressable>
            </View>
          </View>
        )}

        {isEmpty ? (
          <Rise delayMs={riseDelay} index={1} className="flex-1 items-center justify-center gap-3">
            <Text className="font-heading text-title text-foreground">Your vault is empty</Text>
            <Text className="font-body text-body text-muted">Everything you save is encrypted on this device first.</Text>
            <View className="mt-2 w-64">
              <Button title="Add your first password" onPress={() => router.push('/entry/new')} />
            </View>
          </Rise>
        ) : (
          <>
            <Rise delayMs={riseDelay} index={1} className="mt-5 flex-row items-center gap-2">
              <View className="min-h-12 flex-1 flex-row items-center gap-2 rounded-full border border-surface-edge bg-surface px-4">
                <Icon name="search" color={color.muted} size={18} />
                <TextInput
                  accessibilityLabel="Search"
                  placeholder="Search your vault"
                  placeholderTextColor={color.muted}
                  value={search}
                  onChangeText={setSearch}
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="min-h-12 flex-1 font-body text-body text-foreground"
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Sort: ${SORT_LABELS[sort]}`}
                onPress={() => setSort(SORT_ORDER[(SORT_ORDER.indexOf(sort) + 1) % SORT_ORDER.length]!)}
                className="min-h-12 justify-center rounded-full border border-surface-edge bg-soft px-4"
              >
                <Text className="font-heading text-label text-foreground">{SORT_LABELS[sort]}</Text>
              </Pressable>
            </Rise>

            {labelList.length > 0 && (
              <Rise delayMs={riseDelay} index={2} className="mt-3">
                <LabelChips labels={labelList} selected={chosenLabels} onToggle={toggleLabel} />
              </Rise>
            )}

            <Animated.FlatList
              className="mt-4"
              data={list}
              keyExtractor={(e) => e.id}
              contentContainerClassName="gap-2.5 pb-28"
              // Rows below a deleted one slide up to close the gap.
              itemLayoutAnimation={LinearTransition.duration(D.close - D.rowOut)}
              // The pull starts a sync; its progress shows in the indicator above, not the system spinner.
              refreshControl={
                <RefreshControl
                  refreshing={false}
                  onRefresh={() => refresh(true)}
                  tintColor="transparent"
                  colors={['transparent']}
                  progressBackgroundColor="transparent"
                />
              }
              ListEmptyComponent={<Text className="mt-10 text-center font-body text-body text-muted">{emptyMessage}</Text>}
              renderItem={({ item, index }) => {
                const details = entryAsText(item.data);
                return (
                  <Rise delayMs={riseDelay} index={Math.min(index + 2, 8)}>
                    <EntryRow
                      name={item.data.name}
                      subtitle={subtitle(item.data)}
                      highlight={item.id === savedId ? 'saved' : updated.has(item.id) ? 'updated' : undefined}
                      leaving={leaving.has(item.id)}
                      onPress={(avatar) => {
                        if (avatar) leave('openedFrom', { id: item.id, icon: avatar });
                        router.push(`/entry/${item.id}`);
                      }}
                      onCopy={
                        details
                          ? () => {
                              copySecret(details);
                              track(EVENT.PASSWORD_COPIED, { field_type: 'all' });
                            }
                          : undefined
                      }
                      onDelete={() => deleteEntry(item.id, item.data.name)}
                    />
                  </Rise>
                );
              }}
            />
          </>
        )}

        {error && (
          <View accessibilityLiveRegion="polite" className="absolute bottom-8 self-center rounded-full border border-danger bg-danger-soft px-5 py-3">
            <Text className="font-heading text-label text-danger">{error}</Text>
          </View>
        )}
      </Screen>
      <NavBar />
      <GroupDrawer visible={drawer} onClose={() => setDrawer(false)} groupId={groupId} sort={sort} />
    </VaultIris>
  );
}

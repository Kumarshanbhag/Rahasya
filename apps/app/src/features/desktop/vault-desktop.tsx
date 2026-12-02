import { size } from '@rahasya/tokens';
import { showToast } from '@rahasya/motion';
import { Button, EntryRow, Icon, SegmentedControl, useTheme } from '@rahasya/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useVault } from '@/features/vault';
import { AddEntryScreen } from '@/features/vault/add-entry-screen';
import { EditEntryScreen } from '@/features/vault/edit-entry-screen';
import { mainSecret, subtitle } from '@/features/vault/entry';
import { EntryScreen } from '@/features/vault/entry-screen';
import { withSubgroups } from '@/features/vault/groups';
import { useLabelFilter } from '@/features/vault/label-filter';
import { SORT_LABELS, type SortOrder, visibleEntries } from '@/features/vault/vault-list';
import { copySecret } from '@/lib/clipboard';
import { useDesktop } from '@/lib/use-desktop';
import { searchField, useDesktopSearch } from './desktop-search';
import { DesktopShell } from './desktop-shell';
import { keyAction } from './keys';

type Kind = 'all' | 'login' | 'card' | 'note';
// TODO(spec): the filters are All, Logins, Cards and Notes; bank and Wi-Fi entries show under All only.
const KINDS: { value: Kind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'login', label: 'Logins' },
  { value: 'card', label: 'Cards' },
  { value: 'note', label: 'Notes' },
];
const SORT_ORDER: SortOrder[] = ['name-asc', 'name-desc', 'newest', 'oldest'];

export type Detail = { kind: 'view'; id: string } | { kind: 'edit'; id: string } | { kind: 'add' } | { kind: 'none' };

type Props = {
  groupId?: string;
  favourites?: boolean;
  /** What the detail pane starts with, such as an entry opened from a link or "Use password" from the generator. */
  start?: Detail;
};

const isTyping = () => {
  const el = typeof document === 'undefined' ? null : document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);
};

/**
 * The vault on a desktop browser: the sidebar, the list of entries, and the open entry beside it. Adding and
 * editing happen in the entry's pane. Keyboard: Ctrl K searches, ↑ ↓ move, Enter opens, C copies, E edits, Esc
 * closes.
 */
export function VaultDesktop({ groupId, favourites = false, start }: Props) {
  const { color } = useTheme();
  const compact = useDesktop() === 'compact';
  const entries = useVault((s) => s.entries);
  const groups = useVault((s) => s.groups);
  const labels = useVault((s) => s.labels);
  const sync = useVault((s) => s.sync);
  const trash = useVault((s) => s.trash);
  const restore = useVault((s) => s.restore);
  const chosenLabels = useLabelFilter((s) => s.selected);
  const query = useDesktopSearch((s) => s.query);
  const setQuery = useDesktopSearch((s) => s.setQuery);
  const [kind, setKind] = useState<Kind>('all');
  const [sort, setSort] = useState<SortOrder>('name-asc');
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string>();

  const list = useMemo(() => {
    const shown = Object.fromEntries(
      Object.entries(entries).filter(([, e]) => (kind === 'all' || e.data.template === kind) && (!favourites || e.data.favourite)),
    );
    const within = groupId && groups[groupId] ? withSubgroups(groups, groupId) : undefined;
    return visibleEntries(shown, { search: query, sort, within, labelIds: chosenLabels.filter((l) => labels[l]) });
  }, [entries, groups, labels, chosenLabels, groupId, favourites, kind, query, sort]);

  // The first entry is open when the vault appears; an entry that leaves the list (Trash, a filter) closes.
  const [detail, setDetail] = useState<Detail>(start ?? { kind: 'none' });
  const openId = detail.kind === 'view' || detail.kind === 'edit' ? detail.id : undefined;
  const firstOpened = useRef(!!start);
  useEffect(() => {
    if (!firstOpened.current && list[0]) {
      firstOpened.current = true;
      setDetail({ kind: 'view', id: list[0].id });
    }
    if (openId && !entries[openId]) setDetail({ kind: 'none' });
  }, [openId, list, entries]);

  async function refresh() {
    setSyncing(true);
    try {
      await sync();
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  }
  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fetch once when the vault opens
  }, []);

  async function remove(id: string, name: string) {
    try {
      await trash(id);
      showToast(`Moved ${name} to Trash`, { action: { label: 'Undo', onPress: () => restore(id) } });
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Keyboard shortcuts, read fresh on every key so they always act on what's on screen.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const action = keyAction(e, isTyping());
    if (!action) return;
    const at = list.findIndex((x) => x.id === openId);
    const step = (by: number) => list[Math.min(list.length - 1, Math.max(0, at + by))];
    const target = action === 'up' ? step(-1) : action === 'down' ? step(1) : undefined;
    const open = openId ? entries[openId] : undefined;
    e.preventDefault();
    if (action === 'search') searchField.current?.focus();
    if (target) setDetail({ kind: 'view', id: target.id });
    if (action === 'open' && !openId && list[0]) setDetail({ kind: 'view', id: list[0].id });
    if (action === 'edit' && openId) setDetail({ kind: 'edit', id: openId });
    if (action === 'copy' && open) {
      const secret = mainSecret(open.data);
      if (secret) copySecret(secret.value);
    }
    if (action === 'close') {
      if (detail.kind === 'edit') setDetail({ kind: 'view', id: detail.id });
      else if (detail.kind === 'add') setDetail({ kind: 'none' });
      else if (query) setQuery('');
    }
  };
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const listener = (e: KeyboardEvent) => keys.current(e);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  const title = favourites ? 'Favourites' : groupId && groups[groupId] ? groups[groupId].name : 'All items';

  return (
    <DesktopShell section={favourites ? 'favourites' : 'vault'} groupId={groupId}>
      <View className="flex-1 flex-row">
        <View className="border-r border-surface-edge" style={{ width: size.listPane }}>
          <View className="gap-3 px-5 pb-3 pt-6">
            <View className="flex-row items-center gap-2">
              <View className="flex-1">
                <Text accessibilityRole="header" numberOfLines={1} className="font-heading text-title text-foreground">
                  {title}
                </Text>
                <Text className="font-body text-label text-muted">
                  {list.length} {list.length === 1 ? 'entry' : 'entries'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={syncing ? 'Syncing' : 'Sync'}
                onPress={refresh}
                className="size-11 items-center justify-center rounded-full border border-surface-edge bg-soft"
              >
                <Icon name="refresh" color={color.accent} size={18} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="New entry"
                onPress={() => setDetail({ kind: 'add' })}
                className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-accent px-4"
              >
                <Icon name="plus" color={color.onAccent} size={16} />
                <Text className="font-heading text-label text-on-accent">New</Text>
              </Pressable>
            </View>
            {compact && (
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
                  onChangeText={setQuery}
                  autoCapitalize="none"
                  autoCorrect={false}
                  className="min-h-11 flex-1 font-body text-label text-foreground"
                />
              </View>
            )}
            <SegmentedControl label="Show" options={KINDS} value={kind} onChange={setKind} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Sort: ${SORT_LABELS[sort]}`}
              onPress={() => setSort(SORT_ORDER[(SORT_ORDER.indexOf(sort) + 1) % SORT_ORDER.length]!)}
              className="min-h-9 justify-center self-start rounded-full border border-surface-edge bg-soft px-3"
            >
              <Text className="font-heading text-caption text-foreground">{SORT_LABELS[sort]}</Text>
            </Pressable>
            {error && <Text className="font-body text-label text-danger">{error}</Text>}
          </View>
          <FlatList
            data={list}
            keyExtractor={(e) => e.id}
            contentContainerClassName="gap-2 px-5 pb-6"
            ListEmptyComponent={
              <Text className="mt-8 text-center font-body text-body text-muted">{query.trim() ? `No matches for '${query.trim()}'` : 'Nothing here yet'}</Text>
            }
            renderItem={({ item }) => {
              const secret = mainSecret(item.data);
              return (
                <EntryRow
                  name={item.data.name}
                  subtitle={subtitle(item.data)}
                  selected={item.id === openId}
                  onPress={() => setDetail({ kind: 'view', id: item.id })}
                  onCopy={secret ? () => copySecret(secret.value) : undefined}
                  onDelete={() => remove(item.id, item.data.name)}
                />
              );
            }}
          />
        </View>

        <View className="flex-1">
          {detail.kind === 'view' && (
            <EntryScreen key={detail.id} id={detail.id} onClose={() => setDetail({ kind: 'none' })} onEdit={() => setDetail({ kind: 'edit', id: detail.id })} />
          )}
          {detail.kind === 'edit' && <EditEntryScreen key={detail.id} id={detail.id} onClose={() => setDetail({ kind: 'view', id: detail.id })} />}
          {detail.kind === 'add' && <AddEntryScreen groupId={groupId} onClose={(saved) => setDetail(saved ? { kind: 'view', id: saved } : { kind: 'none' })} />}
          {detail.kind === 'none' && (
            <View className="flex-1 items-center justify-center gap-3 px-8">
              <Text className="font-heading text-title text-foreground">{Object.keys(entries).length ? 'Nothing selected' : 'Your vault is empty'}</Text>
              <Text className="text-center font-body text-body text-muted">
                {Object.keys(entries).length ? 'Choose an entry on the left, or add a new one.' : 'Everything you save is encrypted on this device first.'}
              </Text>
              <View className="mt-2 w-56">
                <Button title="New entry" onPress={() => setDetail({ kind: 'add' })} />
              </View>
            </View>
          )}
        </View>
      </View>
    </DesktopShell>
  );
}

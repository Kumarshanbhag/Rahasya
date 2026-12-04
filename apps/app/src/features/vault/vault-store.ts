import { EVENT, track } from '@rahasya/analytics';
import { TRASH_RETENTION_MS } from '@rahasya/config';
import { fromBase64, openJson, randomId, sealJson, toBase64 } from '@rahasya/crypto';
import { createStore } from 'zustand/vanilla';
import { type EntryData, forSaving, recordHistory } from './entry';
import { withSubgroups } from './groups';
import type { StoredItem, StoredVault, VaultDisk } from './vault-disk';

export type Entry = {
  id: string;
  data: EntryData;
  groupId: string | null;
  labelIds: string[];
  /** This phone's change counter at the entry's last change. */
  revision: number;
  createdAt: string;
  updatedAt: string;
  /** Set while the entry is in Trash. */
  deletedAt: string | null;
};

/** A folder for entries, nested up to three levels. Its name is encrypted like everything else. */
export type Group = { id: string; parentId: string | null; name: string; sortOrder: number; createdAt: string };
/** A tag an entry can carry several of. */
export type Label = { id: string; name: string; createdAt: string };

type VaultState = {
  entries: Record<string, Entry>;
  groups: Record<string, Group>;
  labels: Record<string, Label>;
  /** The vault's change counter as last read from the phone. */
  revision: number;
  /** Entries stored on the phone that this vault key can't open (damaged, or written with another key). */
  unreadable: number;
  /** Reads the vault from the phone and decrypts it; entries in Trash for over 30 days are deleted on the way. */
  sync(): Promise<void>;
  /** Encrypts and saves a new or edited entry. `conflict` stays for the screens; one phone can't clash with itself. */
  save(input: { id?: string; data: EntryData; groupId?: string | null; labelIds?: string[] }): Promise<{ id: string; conflict: boolean }>;
  trash(id: string): Promise<void>;
  restore(id: string): Promise<void>;
  purge(id: string): Promise<void>;
  addGroup(name: string, parentId: string | null): Promise<string>;
  renameGroup(id: string, name: string): Promise<void>;
  /** Deletes a group and every subgroup in it; their entries stay in the vault, in no group. */
  deleteGroup(id: string): Promise<void>;
  addLabel(name: string): Promise<string>;
  renameLabel(id: string, name: string): Promise<void>;
  /** Deletes a label and takes it off every entry. */
  deleteLabel(id: string): Promise<void>;
  /** Forgets every decrypted entry; called when the vault locks. */
  clear(): void;
};

type SessionAccess = { getState(): { vaultKey?: Uint8Array; vaultId?: string } };

const empty = (): StoredVault => ({ revision: 0, items: {}, groups: {}, labels: {}, removed: {} });

/**
 * The open vault. Entries are decrypted in memory only while unlocked; every change is encrypted first and then
 * written to the phone's storage, which never holds anything readable.
 */
export function createVault({ disk, session, now = () => new Date() }: { disk: VaultDisk; session: SessionAccess; now?: () => Date }) {
  const key = () => {
    const { vaultKey } = session.getState();
    if (!vaultKey) throw new Error('The vault is locked');
    return vaultKey;
  };
  const owner = () => {
    const { vaultId } = session.getState();
    if (!vaultId) throw new Error('There is no vault on this phone');
    return vaultId;
  };
  const seal = (value: unknown) => toBase64(sealJson(key(), value));

  // What is on the phone right now, still encrypted. Changes run one at a time so two quick saves can't overwrite
  // each other, and memory only moves on once the phone has the change.
  let stored = empty();
  let queue: Promise<unknown> = Promise.resolve();
  function write<T>(change: (next: StoredVault) => T): Promise<T> {
    const run = queue.then(async () => {
      const next: StoredVault = {
        ...stored,
        revision: stored.revision + 1,
        items: { ...stored.items },
        groups: { ...stored.groups },
        labels: { ...stored.labels },
        removed: { ...stored.removed },
      };
      const result = change(next);
      await disk.write(owner(), next);
      stored = next;
      return result;
    });
    queue = run.catch(() => {});
    return run;
  }

  return createStore<VaultState>()((set, get) => {
    const update = (id: string, change: Partial<Entry>) => {
      const entry = get().entries[id];
      if (entry) set({ entries: { ...get().entries, [id]: { ...entry, ...change } } });
    };
    const changeItem = (id: string, change: Partial<StoredItem>) =>
      write((next) => {
        const item = next.items[id];
        if (!item) throw new Error("This entry isn't in your vault");
        next.items[id] = { ...item, ...change, revision: next.revision, updatedAt: now().toISOString() };
        return next.items[id];
      });

    return {
      entries: {},
      groups: {},
      labels: {},
      revision: 0,
      unreadable: 0,

      async sync() {
        const vaultKey = key();
        stored = (await disk.read(owner())) ?? empty();
        const cutoff = now().getTime() - TRASH_RETENTION_MS;
        const expired = Object.keys(stored.items).filter((id) => {
          const deletedAt = stored.items[id]!.deletedAt;
          return deletedAt && Date.parse(deletedAt) < cutoff;
        });
        if (expired.length) {
          await write((next) =>
            expired.forEach((id) => {
              delete next.items[id];
              next.removed![id] = now().toISOString();
            }),
          );
        }

        const entries: Record<string, Entry> = {};
        let unreadable = 0;
        for (const [id, item] of Object.entries(stored.items)) {
          try {
            entries[id] = { id, ...item, data: openJson<EntryData>(vaultKey, fromBase64(item.blob)) };
          } catch {
            unreadable++; // left on the phone untouched, in case the right key comes back (a restore)
          }
        }
        const groups: Record<string, Group> = {};
        for (const [id, g] of Object.entries(stored.groups)) {
          const name = openName(vaultKey, g.nameEnc);
          if (name !== undefined) groups[id] = { id, parentId: g.parentId, name, sortOrder: g.sortOrder, createdAt: g.createdAt };
        }
        const labels: Record<string, Label> = {};
        for (const [id, l] of Object.entries(stored.labels)) {
          const name = openName(vaultKey, l.nameEnc);
          if (name !== undefined) labels[id] = { id, name, createdAt: l.createdAt };
        }
        set({ entries, groups, labels, revision: stored.revision, unreadable });
      },

      async save({ id = randomId(), data, groupId = null, labelIds = [] }) {
        const existing = get().entries[id];
        const toSave = existing ? recordHistory(existing.data, forSaving(data), now()) : forSaving(data);
        const blob = seal(toSave);
        const at = now().toISOString();
        const item = await write((next) => {
          next.items[id] = {
            blob,
            groupId,
            labelIds,
            revision: next.revision,
            createdAt: next.items[id]?.createdAt ?? at,
            updatedAt: at,
            deletedAt: next.items[id]?.deletedAt ?? null,
          };
          return next.items[id];
        });
        const { blob: _sealed, ...facts } = item;
        set({ entries: { ...get().entries, [id]: { id, ...facts, data: toSave } }, revision: item.revision });
        return { id, conflict: false };
      },

      async trash(id) {
        const { revision, deletedAt } = await changeItem(id, { deletedAt: now().toISOString() });
        update(id, { revision, deletedAt });
        track(EVENT.ENTRY_DELETED);
      },

      async restore(id) {
        const { revision } = await changeItem(id, { deletedAt: null });
        update(id, { revision, deletedAt: null });
        track(EVENT.ENTRY_RESTORED);
      },

      async purge(id) {
        await write((next) => {
          delete next.items[id];
          next.removed![id] = now().toISOString();
        });
        const { [id]: _gone, ...rest } = get().entries;
        set({ entries: rest });
      },

      async addGroup(name, parentId) {
        const siblings = Object.values(get().groups).filter((g) => g.parentId === parentId).length;
        const group: Group = { id: randomId(), parentId, name: name.trim(), sortOrder: siblings, createdAt: now().toISOString() };
        const nameEnc = seal(group.name);
        await write(
          (next) => (next.groups[group.id] = { parentId, nameEnc, sortOrder: group.sortOrder, createdAt: group.createdAt, updatedAt: group.createdAt }),
        );
        set({ groups: { ...get().groups, [group.id]: group } });
        return group.id;
      },

      async renameGroup(id, name) {
        const group = { ...get().groups[id]!, name: name.trim() };
        const nameEnc = seal(group.name);
        await write((next) => (next.groups[id] = { ...next.groups[id]!, nameEnc, updatedAt: now().toISOString() }));
        set({ groups: { ...get().groups, [id]: group } });
      },

      async deleteGroup(id) {
        const gone = withSubgroups(get().groups, id);
        await write((next) => {
          gone.forEach((g) => {
            delete next.groups[g];
            next.removed![g] = now().toISOString();
          });
          for (const [itemId, item] of Object.entries(next.items)) {
            if (item.groupId && gone.has(item.groupId)) next.items[itemId] = { ...item, groupId: null, revision: next.revision };
          }
        });
        const groups = Object.fromEntries(Object.entries(get().groups).filter(([g]) => !gone.has(g)));
        const entries = Object.fromEntries(
          Object.entries(get().entries).map(([e, entry]) => [e, entry.groupId && gone.has(entry.groupId) ? { ...entry, groupId: null } : entry]),
        );
        set({ groups, entries });
      },

      async addLabel(name) {
        const label: Label = { id: randomId(), name: name.trim(), createdAt: now().toISOString() };
        const nameEnc = seal(label.name);
        await write((next) => (next.labels[label.id] = { nameEnc, createdAt: label.createdAt, updatedAt: label.createdAt }));
        set({ labels: { ...get().labels, [label.id]: label } });
        return label.id;
      },

      async renameLabel(id, name) {
        const label = { ...get().labels[id]!, name: name.trim() };
        const nameEnc = seal(label.name);
        await write((next) => (next.labels[id] = { ...next.labels[id]!, nameEnc, updatedAt: now().toISOString() }));
        set({ labels: { ...get().labels, [id]: label } });
      },

      async deleteLabel(id) {
        await write((next) => {
          delete next.labels[id];
          next.removed![id] = now().toISOString();
          for (const [itemId, item] of Object.entries(next.items)) {
            if (item.labelIds.includes(id)) next.items[itemId] = { ...item, labelIds: item.labelIds.filter((l) => l !== id), revision: next.revision };
          }
        });
        const { [id]: _gone, ...labels } = get().labels;
        const entries = Object.fromEntries(
          Object.entries(get().entries).map(([e, entry]) => [e, { ...entry, labelIds: entry.labelIds.filter((l) => l !== id) }]),
        );
        set({ labels, entries });
      },

      clear: () => set({ entries: {}, groups: {}, labels: {}, revision: 0, unreadable: 0 }),
    };
  });
}

/** A group or label name this key can't open is left out rather than breaking the drawer. */
function openName(vaultKey: Uint8Array, nameEnc: string) {
  try {
    return openJson<string>(vaultKey, fromBase64(nameEnc));
  } catch {
    return undefined;
  }
}

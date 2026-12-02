import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The vault as it lies on the phone: only ciphertext, plus the few plain facts needed to file it (which group, which
 * labels, dates). Nothing here can be read without the vault key, so the file is safe to copy into a backup as is.
 */
export type StoredItem = {
  /** The encrypted entry: name, fields, notes, history. */
  blob: string;
  groupId: string | null;
  labelIds: string[];
  /** This phone's change counter at the entry's last change. */
  revision: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};
/** `updatedAt` (set on every rename) lets a merge keep the newer name. */
export type StoredGroup = { parentId: string | null; nameEnc: string; sortOrder: number; createdAt: string; updatedAt?: string };
export type StoredLabel = { nameEnc: string; createdAt: string; updatedAt?: string };
export type StoredVault = {
  /** Goes up by one with every change, so later merges can tell which copy is newer. */
  revision: number;
  items: Record<string, StoredItem>;
  groups: Record<string, StoredGroup>;
  labels: Record<string, StoredLabel>;
  /**
   * Entries deleted forever, and deleted groups and labels, with when: carried in backups so the deletion reaches
   * other phones instead of the thing coming back from an older copy.
   */
  removed?: Record<string, string>;
};

export type VaultDisk = {
  read(vaultId: string): Promise<StoredVault | null>;
  write(vaultId: string, vault: StoredVault): Promise<void>;
  remove(vaultId: string): Promise<void>;
};

const key = (vaultId: string) => `rahasya.vault.${vaultId}`;

// ponytail: one encrypted document rewritten on every change; fine for a few thousand entries. Move to expo-sqlite rows
// if saving ever feels slow or a vault nears Android's 6 MB AsyncStorage default.
/** The phone's own storage: SQLite-backed AsyncStorage on Android, localStorage in a browser. Keyed by vault id. */
export const vaultDisk: VaultDisk = {
  async read(vaultId) {
    const raw = await AsyncStorage.getItem(key(vaultId));
    return raw ? (JSON.parse(raw) as StoredVault) : null;
  },
  write: (vaultId, vault) => AsyncStorage.setItem(key(vaultId), JSON.stringify(vault)),
  remove: (vaultId) => AsyncStorage.removeItem(key(vaultId)),
};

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
export type StoredGroup = { parentId: string | null; nameEnc: string; sortOrder: number; createdAt: string };
export type StoredLabel = { nameEnc: string; createdAt: string };
export type StoredVault = {
  /** Goes up by one with every change, so later merges can tell which copy is newer. */
  revision: number;
  items: Record<string, StoredItem>;
  groups: Record<string, StoredGroup>;
  labels: Record<string, StoredLabel>;
};

export type VaultDisk = {
  read(owner: string): Promise<StoredVault | null>;
  write(owner: string, vault: StoredVault): Promise<void>;
};

const key = (owner: string) => `rahasya.vault.${owner}`;

// ponytail: one encrypted document rewritten on every change; fine for a few thousand entries. Move to expo-sqlite rows
// if saving ever feels slow or a vault nears Android's 6 MB AsyncStorage default.
/** The phone's own storage: SQLite-backed AsyncStorage on Android, localStorage in a browser. One vault per account. */
export const vaultDisk: VaultDisk = {
  async read(owner) {
    const raw = await AsyncStorage.getItem(key(owner));
    return raw ? (JSON.parse(raw) as StoredVault) : null;
  },
  write: (owner, vault) => AsyncStorage.setItem(key(owner), JSON.stringify(vault)),
};

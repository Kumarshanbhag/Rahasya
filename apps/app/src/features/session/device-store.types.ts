import type { KdfParams } from '@rahasya/crypto';

/**
 * What the phone remembers about its vault between launches. Nothing here opens the vault: the vault key is kept
 * only wrapped under the master password (and, if made, the recovery key). The rest are rules for unlocking.
 */
export type SavedVault = {
  /** Names this vault's storage, and lets a backup be matched to it. */
  vaultId: string;
  kdfSalt: string;
  kdfParams: KdfParams;
  wrappedVaultKey: string;
  /** When the master password was set or last changed; a newer one in a backup is adopted when merging. */
  passwordChangedAt: string;
  /** A short value sealed with the vault key, to tell a right key from a wrong one without the master password. */
  keyCheck: string;
  /** The vault key locked with the recovery key, if one was made; the recovery key itself is never stored. */
  recoveryWrappedVaultKey?: string;
  recoveryChangedAt?: string;
  createdAt: string;
  /** Fingerprint unlock is on: the vault key also sits in the Keystore, released only by a strong biometric. */
  fingerprint: boolean;
  /** When the master password was last typed, and the phone's boot time then (unknown in a browser). */
  passwordTypedAt: number;
  bootTime: number | null;
  /** Wrong master passwords in a row, and when the next try is allowed. Kept so restarting the app doesn't reset them. */
  failedUnlocks: number;
  waitUntil: number;
  /** Fingerprint attempts that failed since the master password was last typed. */
  failedFingerprints: number;
  lastBackup?: { at: string; entries: number };
  /** The backup reminder stays away until then. */
  backupSnoozedUntil?: number;
};

export type DeviceStore = {
  read(): Promise<SavedVault | null>;
  save(vault: SavedVault): Promise<void>;
  forget(): Promise<void>;
};

/**
 * Fingerprint unlock. `store` puts the vault key in the Android Keystore behind a strong biometric; `release` asks
 * for a fingerprint and gives it back. Android throws the stored key away when a new fingerprint is enrolled
 * ('changed'). `confirm` only checks a fingerprint, before exporting or merging a backup.
 */
export type Biometrics = {
  available(): Promise<boolean>;
  store(vaultKey: Uint8Array): Promise<void>;
  release(): Promise<Uint8Array | 'changed' | 'cancelled' | 'failed'>;
  confirm(reason: string): Promise<boolean>;
  forget(): Promise<void>;
};

import { CRYPTO } from '@rahasya/config';
import { createAccountKeys, createRecoveryKey, fromBase64, openJson, ready, sealJson, toBase64 } from '@rahasya/crypto';
import type { SavedVault } from '@/features/session/device-store.types';
import { blankEntry, type EntryData } from '@/features/vault/entry';
import type { StoredItem, StoredVault } from '@/features/vault/vault-disk';
import { backupFileName, checkBackup, mergeVaults, openBackup, unlockBackup, unlockBackupWithRecoveryKey, writeBackup } from '../backup';

const FAST = { memoryKiB: CRYPTO.argon2Min.memoryKiB, iterations: 1, parallelism: 1 };
const PASSWORD = 'orbit candle mango thunder';
const AT = new Date('2026-12-02T10:00:00.000Z');

let vaultKey: Uint8Array;
let saved: SavedVault;
let recoveryText: string;

beforeAll(async () => {
  await ready();
  const keys = createAccountKeys(PASSWORD, FAST);
  vaultKey = keys.vaultKey;
  const recovery = createRecoveryKey(vaultKey);
  recoveryText = recovery.text;
  saved = {
    vaultId: 'v1',
    kdfSalt: toBase64(keys.kdfSalt),
    kdfParams: FAST,
    wrappedVaultKey: toBase64(keys.wrappedVaultKey),
    passwordChangedAt: '2026-11-01T00:00:00.000Z',
    keyCheck: toBase64(sealJson(vaultKey, 'rahasya')),
    recoveryWrappedVaultKey: toBase64(recovery.wrappedVaultKey),
    recoveryChangedAt: '2026-11-01T00:00:00.000Z',
    createdAt: '2026-11-01T00:00:00.000Z',
    fingerprint: false,
    passwordTypedAt: 0,
    bootTime: null,
    failedUnlocks: 0,
    waitUntil: 0,
    failedFingerprints: 0,
  };
});

function login(name: string, password: string): EntryData {
  const e = blankEntry('login');
  e.name = name;
  e.fields[1]!.value = password;
  return e;
}
const item = (data: EntryData, extra: Partial<StoredItem> = {}): StoredItem => ({
  blob: toBase64(sealJson(vaultKey, data)),
  groupId: null,
  labelIds: [],
  revision: 1,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  deletedAt: null,
  ...extra,
});
const vault = (items: Record<string, StoredItem>, extra: Partial<StoredVault> = {}): StoredVault => ({ revision: 3, items, groups: {}, labels: {}, ...extra });
const opened = (i: StoredItem) => openJson<EntryData>(vaultKey, fromBase64(i.blob));
const backupOf = (v: StoredVault) => writeBackup({ saved, vault: v, vaultKey, settings: { theme: { mode: 'dark' } }, device: 'Pixel 8', at: AT });

describe('writing and reading a backup', () => {
  it('names the file by date', () => {
    expect(backupFileName(AT)).toBe('rahasya-backup-2026-12-02.rhs');
  });

  it('holds nothing readable: no password, no entry name', () => {
    const text = backupOf(vault({ e1: item(login('Netflix', 'Qv7#mR2!tL9x')) }));
    expect(text).not.toContain('Netflix');
    expect(text).not.toContain('Qv7#mR2!tL9x');
    expect(text).not.toContain(PASSWORD);
  });

  it('opens with the master password and gives back the vault and settings exactly', () => {
    const v = vault({ e1: item(login('Netflix', 'Qv7#mR2!tL9x')) }, { removed: { gone: '2026-11-15T00:00:00.000Z' } });
    const backup = checkBackup(backupOf(v));
    expect(backup.header).toMatchObject({ entryCount: 1, device: 'Pixel 8', vaultId: 'v1' });
    const key = unlockBackup(backup, PASSWORD);
    const { vault: back, settings } = openBackup(backup, key);
    expect(back).toEqual(v);
    expect(settings).toEqual({ theme: { mode: 'dark' } });
  });

  it('opens with the recovery key when the master password is forgotten', () => {
    const backup = checkBackup(backupOf(vault({})));
    expect(() => unlockBackup(backup, 'not the password at all')).toThrow('Incorrect master password for this backup.');
    expect(toBase64(unlockBackupWithRecoveryKey(backup, recoveryText))).toBe(toBase64(vaultKey));
  });
});

describe('refusing a bad file before anything is written', () => {
  it('refuses something that isn’t a backup', () => {
    expect(() => checkBackup('hello')).toThrow('This isn’t a Rahasya backup file.');
    expect(() => checkBackup(JSON.stringify({ format: 'other' }))).toThrow('This isn’t a Rahasya backup file.');
  });

  it('asks for an app update when the backup is from a newer version', () => {
    const raw = JSON.parse(backupOf(vault({})));
    expect(() => checkBackup(JSON.stringify({ ...raw, version: 2 }))).toThrow('newer version of Rahasya');
  });

  it('refuses weakened Argon2id settings, which would make the password cheap to guess', () => {
    const raw = JSON.parse(backupOf(vault({})));
    expect(() => checkBackup(JSON.stringify({ ...raw, kdfParams: { memoryKiB: 1024, iterations: 1, parallelism: 1 } }))).toThrow('protection settings');
  });

  it('refuses a damaged file', () => {
    const raw = JSON.parse(backupOf(vault({})));
    expect(() => checkBackup(JSON.stringify({ ...raw, wrappedVaultKey: 'not base64!' }))).toThrow('This backup file is damaged.');
  });

  it('detects any change to the readable header, such as a swapped recovery key', () => {
    const raw = JSON.parse(backupOf(vault({})));
    const other = createRecoveryKey(vaultKey);
    const tampered = checkBackup(JSON.stringify({ ...raw, recoveryWrappedVaultKey: toBase64(other.wrappedVaultKey) }));
    expect(() => openBackup(tampered, vaultKey)).toThrow('This backup was changed after it was made.');
  });

  it('detects any change to the sealed part', () => {
    const raw = JSON.parse(backupOf(vault({})));
    const bytes = fromBase64(raw.sealed);
    bytes[bytes.length - 1]! ^= 1;
    expect(() => openBackup(checkBackup(JSON.stringify({ ...raw, sealed: toBase64(bytes) })), vaultKey)).toThrow('changed after it was made');
  });

  it('refuses a backup of a different vault', () => {
    const backup = checkBackup(backupOf(vault({})));
    expect(() => openBackup(backup, new Uint8Array(32).fill(3))).toThrow('This backup is from a different vault');
  });
});

describe('merging another phone’s backup', () => {
  it('adds entries only the backup has', () => {
    const result = mergeVaults(vault({ a: item(login('A', 'pw-a')) }), vault({ b: item(login('B', 'pw-b')) }), vaultKey, AT);
    expect(Object.keys(result.vault.items).sort()).toEqual(['a', 'b']);
    expect(result).toMatchObject({ added: 1, updated: 0, removed: 0 });
  });

  it('keeps the newer edit and puts the older password into history', () => {
    const mine = vault({ e: item(login('Netflix', 'old password'), { updatedAt: '2026-11-10T00:00:00.000Z' }) });
    const theirs = vault({ e: item(login('Netflix', 'new password'), { updatedAt: '2026-11-20T00:00:00.000Z' }) });
    const result = mergeVaults(mine, theirs, vaultKey, AT);
    const merged = opened(result.vault.items.e!);
    expect(merged.fields[1]!.value).toBe('new password');
    expect(merged.passwordHistory.map((p) => p.value)).toContain('old password');
    expect(result.updated).toBe(1);
  });

  it('keeps this phone’s edit when it is the newer one, still saving the other password in history', () => {
    const mine = vault({ e: item(login('Netflix', 'mine, newer'), { updatedAt: '2026-11-20T00:00:00.000Z' }) });
    const theirs = vault({ e: item(login('Netflix', 'theirs, older'), { updatedAt: '2026-11-10T00:00:00.000Z' }) });
    const result = mergeVaults(mine, theirs, vaultKey, AT);
    const merged = opened(result.vault.items.e!);
    expect(merged.fields[1]!.value).toBe('mine, newer');
    expect(merged.passwordHistory.map((p) => p.value)).toContain('theirs, older');
    expect(result.updated).toBe(0);
  });

  it('moves an entry to Trash when the other phone trashed it later', () => {
    const mine = vault({ e: item(login('Netflix', 'pw')) });
    const theirs = vault({ e: item(login('Netflix', 'pw'), { updatedAt: '2026-11-20T00:00:00.000Z', deletedAt: '2026-11-20T00:00:00.000Z' }) });
    const result = mergeVaults(mine, theirs, vaultKey, AT);
    expect(result.vault.items.e!.deletedAt).toBe('2026-11-20T00:00:00.000Z');
    expect(result.removed).toBe(1);
  });

  it('an entry deleted forever on either phone stays deleted', () => {
    const mine = vault({ e: item(login('Netflix', 'pw')) });
    const theirs = vault({}, { removed: { e: '2026-11-20T00:00:00.000Z' } });
    const result = mergeVaults(mine, theirs, vaultKey, AT);
    expect(result.vault.items.e).toBeUndefined();
    expect(result.vault.removed!.e).toBe('2026-11-20T00:00:00.000Z');
    expect(mergeVaults(theirs, mine, vaultKey, AT).vault.items.e).toBeUndefined();
  });

  it('keeps the newer name of a group renamed on both phones', () => {
    const name = (n: string, updatedAt: string) => ({
      parentId: null,
      nameEnc: toBase64(sealJson(vaultKey, n)),
      sortOrder: 0,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt,
    });
    const mine = vault({}, { groups: { g: name('Work', '2026-11-05T00:00:00.000Z') } });
    const theirs = vault({}, { groups: { g: name('Office', '2026-11-09T00:00:00.000Z') } });
    const merged = mergeVaults(mine, theirs, vaultKey, AT).vault.groups.g!;
    expect(openJson<string>(vaultKey, fromBase64(merged.nameEnc))).toBe('Office');
  });
});

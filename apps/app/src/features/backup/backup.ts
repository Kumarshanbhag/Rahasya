import { BACKUP, BLOB_OVERHEAD } from '@rahasya/config';
import { fromBase64, kdfParamsAllowed, openJson, openWithRecoveryKey, sealJson, toBase64, unlockVault, wipe, WrongPasswordError } from '@rahasya/crypto';
import type { SavedVault } from '@/features/session/device-store.types';
import type { BackupKeys } from '@/features/session/session';
import type { EntryData } from '@/features/vault/entry';
import { recordHistory } from '@/features/vault/entry';
import type { StoredGroup, StoredItem, StoredLabel, StoredVault } from '@/features/vault/vault-disk';

/**
 * A backup file (.rhs) is JSON: a readable header that says how to open it (the Argon2id settings and salt, and the
 * vault key locked by the master password and, if made, by the recovery key), plus one sealed blob holding the
 * vault exactly as stored, its deletions, the settings and a copy of the header. Nothing in it is readable without
 * the master password or recovery key, and changing any byte, the header included, makes it fail to open.
 */
export type BackupHeader = BackupKeys & { format: 'rahasya-backup'; version: number; createdAt: string; device: string; entryCount: number };
/** Theme and auto-lock choices, carried so a restored phone looks and behaves the same. */
export type BackupSettings = Record<string, unknown>;
export type CheckedBackup = { header: BackupHeader; sealed: string };
type Payload = { header: BackupHeader; vault: StoredVault; settings: BackupSettings };

const FORMAT = 'rahasya-backup';

/** Why a backup can't be used, in words for the person holding the file. */
export class BackupError extends Error {
  name = 'BackupError';
}

/** The file name Android's picker suggests, such as rahasya-backup-2026-12-02.rhs. */
export const backupFileName = (at: Date) => `rahasya-backup-${at.toISOString().slice(0, 10)}.rhs`;

/** The header with its keys in one fixed order, so the copy sealed inside can be compared byte for byte. */
function canonical(h: BackupHeader): BackupHeader {
  return {
    format: h.format,
    version: h.version,
    createdAt: h.createdAt,
    device: h.device,
    entryCount: h.entryCount,
    vaultId: h.vaultId,
    kdfSalt: h.kdfSalt,
    kdfParams: { memoryKiB: h.kdfParams.memoryKiB, iterations: h.kdfParams.iterations, parallelism: h.kdfParams.parallelism },
    wrappedVaultKey: h.wrappedVaultKey,
    passwordChangedAt: h.passwordChangedAt,
    keyCheck: h.keyCheck,
    ...(h.recoveryWrappedVaultKey && { recoveryWrappedVaultKey: h.recoveryWrappedVaultKey, recoveryChangedAt: h.recoveryChangedAt }),
  };
}

/** Writes the backup text. Entries are copied still encrypted, exactly as the phone stores them. */
export function writeBackup(input: { saved: SavedVault; vault: StoredVault; vaultKey: Uint8Array; settings: BackupSettings; device: string; at: Date }) {
  const { saved, vault, vaultKey, settings, device, at } = input;
  const header = canonical({
    format: FORMAT,
    version: BACKUP.formatVersion,
    createdAt: at.toISOString(),
    device,
    entryCount: Object.keys(vault.items).length,
    vaultId: saved.vaultId,
    kdfSalt: saved.kdfSalt,
    kdfParams: saved.kdfParams,
    wrappedVaultKey: saved.wrappedVaultKey,
    passwordChangedAt: saved.passwordChangedAt,
    keyCheck: saved.keyCheck,
    recoveryWrappedVaultKey: saved.recoveryWrappedVaultKey,
    recoveryChangedAt: saved.recoveryChangedAt,
  });
  const payload: Payload = { header, vault, settings };
  return JSON.stringify({ ...header, sealed: toBase64(sealJson(vaultKey, payload)) });
}

const isText = (v: unknown, max = Infinity): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isBase64 = (v: unknown, max = Infinity) => {
  if (!isText(v, max)) return false;
  try {
    fromBase64(v);
    return true;
  } catch {
    return false;
  }
};
const isDate = (v: unknown) => isText(v, 40) && !Number.isNaN(Date.parse(v));
const base64Length = (bytes: number) => Math.ceil(bytes / 3) * 4;

/**
 * Checks a file before anything is decrypted or written: its size, its shape, and that its Argon2id settings are
 * no weaker than the app allows. Throws a BackupError saying what is wrong.
 */
export function checkBackup(text: string): CheckedBackup {
  if (text.length > BACKUP.maxFileBytes) throw new BackupError('This file is too large to be a Rahasya backup.');
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('This isn’t a Rahasya backup file.');
  }
  if (!raw || typeof raw !== 'object' || raw.format !== FORMAT) throw new BackupError('This isn’t a Rahasya backup file.');
  if (raw.version !== BACKUP.formatVersion) {
    throw new BackupError(
      typeof raw.version === 'number' && raw.version > BACKUP.formatVersion
        ? 'This backup was made by a newer version of Rahasya. Update the app first.'
        : 'This isn’t a Rahasya backup file.',
    );
  }
  const keyBlob = base64Length(BLOB_OVERHEAD + 64);
  const shaped =
    isDate(raw.createdAt) &&
    typeof raw.device === 'string' &&
    raw.device.length <= 200 &&
    Number.isInteger(raw.entryCount) &&
    (raw.entryCount as number) >= 0 &&
    (raw.entryCount as number) <= BACKUP.maxEntries &&
    isText(raw.vaultId, 64) &&
    isBase64(raw.kdfSalt, 64) &&
    isBase64(raw.wrappedVaultKey, keyBlob) &&
    isDate(raw.passwordChangedAt) &&
    isBase64(raw.keyCheck, keyBlob) &&
    (raw.recoveryWrappedVaultKey === undefined || (isBase64(raw.recoveryWrappedVaultKey, keyBlob) && isDate(raw.recoveryChangedAt))) &&
    isBase64(raw.sealed);
  if (!shaped) throw new BackupError('This backup file is damaged.');
  if (!kdfParamsAllowed(raw.kdfParams as BackupHeader['kdfParams'])) {
    throw new BackupError('This backup’s protection settings are outside what Rahasya allows, so it can’t be trusted.');
  }
  return { header: canonical(raw as unknown as BackupHeader), sealed: raw.sealed as string };
}

/** Opens the vault key with the master password the backup was made with. */
export function unlockBackup(backup: CheckedBackup, password: string) {
  const { header } = backup;
  try {
    const { authKey, vaultKey } = unlockVault(password, {
      kdfSalt: fromBase64(header.kdfSalt),
      kdfParams: header.kdfParams,
      wrappedVaultKey: fromBase64(header.wrappedVaultKey),
    });
    wipe(authKey);
    return vaultKey;
  } catch (e) {
    if (e instanceof WrongPasswordError) throw new BackupError('Incorrect master password for this backup.');
    throw e;
  }
}

/** Opens the vault key with the recovery key, for someone who has forgotten the master password. */
export function unlockBackupWithRecoveryKey(backup: CheckedBackup, recoveryKey: string) {
  const wrapped = backup.header.recoveryWrappedVaultKey;
  if (!wrapped) throw new BackupError('This backup was made without a recovery key.');
  try {
    return openWithRecoveryKey(recoveryKey, fromBase64(wrapped));
  } catch (e) {
    throw new BackupError((e as Error).message);
  }
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Opens the sealed part, checks it matches its header and is well formed, and returns the vault and settings. */
export function openBackup(backup: CheckedBackup, vaultKey: Uint8Array): { vault: StoredVault; settings: BackupSettings } {
  let payload: Payload;
  try {
    payload = openJson<Payload>(vaultKey, fromBase64(backup.sealed));
  } catch {
    throw new BackupError('This backup is from a different vault, or it was changed after it was made.');
  }
  if (!isRecord(payload) || !isRecord(payload.header) || JSON.stringify(canonical(payload.header)) !== JSON.stringify(backup.header)) {
    throw new BackupError('This backup was changed after it was made.');
  }
  const { vault } = payload;
  const itemMax = base64Length(BACKUP.itemBlobMaxBytes);
  const nameMax = base64Length(BACKUP.nameBlobMaxBytes);
  const wellFormed =
    isRecord(vault) &&
    Number.isInteger(vault.revision) &&
    isRecord(vault.items) &&
    isRecord(vault.groups) &&
    isRecord(vault.labels) &&
    (vault.removed === undefined || isRecord(vault.removed)) &&
    Object.keys(vault.items).length === backup.header.entryCount &&
    Object.values(vault.items).every(
      (i: StoredItem) => isText(i?.blob, itemMax) && isDate(i.createdAt) && isDate(i.updatedAt) && Array.isArray(i.labelIds) && Number.isInteger(i.revision),
    ) &&
    Object.values(vault.groups).every((g: StoredGroup) => isText(g?.nameEnc, nameMax)) &&
    Object.values(vault.labels).every((l: StoredLabel) => isText(l?.nameEnc, nameMax));
  if (!wellFormed) throw new BackupError('This backup file is damaged.');
  return { vault, settings: isRecord(payload.settings) ? payload.settings : {} };
}

export type MergeSummary = { added: number; updated: number; removed: number };

const stamp = (x: { updatedAt?: string; createdAt: string }) => x.updatedAt ?? x.createdAt;
const sameItem = (a: StoredItem, b: StoredItem) =>
  a.blob === b.blob && a.groupId === b.groupId && a.deletedAt === b.deletedAt && a.labelIds.join() === b.labelIds.join();

/**
 * Brings a backup from another phone into this one. Entries match by id; one only in the backup is added; where
 * both changed, the newer edit wins and the older version's hidden values go into password history, so nothing
 * is lost. Anything deleted on either phone stays deleted.
 */
export function mergeVaults(local: StoredVault, incoming: StoredVault, vaultKey: Uint8Array, now: Date): { vault: StoredVault } & MergeSummary {
  const removed: Record<string, string> = { ...local.removed };
  for (const [id, at] of Object.entries(incoming.removed ?? {})) if (!removed[id] || removed[id] < at) removed[id] = at;
  const revision = Math.max(local.revision, incoming.revision) + 1;
  const summary: MergeSummary = { added: 0, updated: 0, removed: 0 };

  const items: Record<string, StoredItem> = {};
  for (const id of new Set([...Object.keys(local.items), ...Object.keys(incoming.items)])) {
    const mine = local.items[id];
    const theirs = incoming.items[id];
    if (removed[id]) {
      if (mine) summary.removed++;
      continue;
    }
    if (!mine) {
      items[id] = { ...theirs!, revision };
      summary.added++;
      continue;
    }
    if (!theirs || sameItem(mine, theirs)) {
      items[id] = mine;
      continue;
    }
    const theirsNewer = theirs.updatedAt > mine.updatedAt || (theirs.updatedAt === mine.updatedAt && theirs.revision > mine.revision);
    const [older, newer] = theirsNewer ? [mine, theirs] : [theirs, mine];
    items[id] = { ...newer, blob: withHistory(older.blob, newer.blob, vaultKey, now), revision };
    if (theirsNewer) {
      if (!mine.deletedAt && theirs.deletedAt) summary.removed++;
      else summary.updated++;
    }
  }

  const named = <T extends StoredGroup | StoredLabel>(mine: Record<string, T>, theirs: Record<string, T>) => {
    const out: Record<string, T> = {};
    for (const id of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
      if (removed[id]) continue;
      const a = mine[id];
      const b = theirs[id];
      out[id] = a && b ? (stamp(b) > stamp(a) ? b : a) : (a ?? b)!;
    }
    return out;
  };

  return { vault: { revision, items, groups: named(local.groups, incoming.groups), labels: named(local.labels, incoming.labels), removed }, ...summary };
}

/** The newer version, carrying the older one's changed hidden values in its history. */
function withHistory(olderBlob: string, newerBlob: string, vaultKey: Uint8Array, now: Date) {
  try {
    const older = openJson<EntryData>(vaultKey, fromBase64(olderBlob));
    const newer = openJson<EntryData>(vaultKey, fromBase64(newerBlob));
    const seen = new Set<string>();
    const history = [...newer.passwordHistory, ...older.passwordHistory]
      .filter((p) => {
        const key = `${p.fieldId}|${p.changedAt}|${p.value}`;
        return !seen.has(key) && seen.add(key);
      })
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
    return toBase64(sealJson(vaultKey, recordHistory({ ...older, passwordHistory: history }, newer, now)));
  } catch {
    return newerBlob; // one side can't be opened: keep the newer as it is rather than lose it
  }
}

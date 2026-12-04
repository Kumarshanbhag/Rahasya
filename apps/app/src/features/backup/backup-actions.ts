import { changeRange, entryRange, EVENT, track } from '@rahasya/analytics';
import type { NightThemeId, ThemeMode } from '@rahasya/tokens';
import Constants from 'expo-constants';
import { session } from '@/features/session';
import { type BackgroundLock, useAutoLockSetting } from '@/features/session/auto-lock';
import { reloadVault } from '@/features/vault';
import { useLabelFilter } from '@/features/vault/label-filter';
import { vaultDisk } from '@/features/vault/vault-disk';
import { useThemeChoice } from '@/theme/theme-choice';
import { wipe } from '@rahasya/crypto';
import {
  backupFileName,
  BackupError,
  type BackupSettings,
  checkBackup,
  type CheckedBackup,
  mergeVaults,
  openBackup,
  unlockBackup,
  writeBackup,
} from './backup';
import { pickBackupFile, saveBackupFile } from './backup-files';

const openKey = () => {
  const { vaultKey } = session.getState();
  if (!vaultKey) throw new Error('The vault is locked');
  return vaultKey;
};

function currentSettings(): BackupSettings {
  const { mode, nightTheme } = useThemeChoice.getState();
  const { minutes, background } = useAutoLockSetting.getState();
  return { theme: { mode, nightTheme }, autoLock: { minutes, background } };
}

function applySettings(settings: BackupSettings) {
  const theme = settings.theme as { mode?: ThemeMode; nightTheme?: NightThemeId } | undefined;
  const autoLock = settings.autoLock as { minutes?: number; background?: BackgroundLock } | undefined;
  if (theme?.mode) useThemeChoice.getState().setMode(theme.mode);
  if (theme?.nightTheme) useThemeChoice.getState().setNightTheme(theme.nightTheme);
  if (typeof autoLock?.minutes === 'number') useAutoLockSetting.getState().setMinutes(autoLock.minutes);
  if (autoLock?.background) useAutoLockSetting.getState().setBackground(autoLock.background);
}

/**
 * Exports the vault as a sealed backup file where the person chooses, reads it back and checks it opens before
 * saying it's saved. Returns the entry count, or null if they cancelled the picker.
 */
export async function exportBackup() {
  const saved = session.getState().savedVault();
  const vaultKey = openKey();
  const vault = (await vaultDisk.read(saved.vaultId)) ?? { revision: 0, items: {}, groups: {}, labels: {} };
  const at = new Date();
  const text = writeBackup({ saved, vault, vaultKey, settings: currentSettings(), device: Constants.deviceName ?? 'Android phone', at });
  const written = await saveBackupFile(backupFileName(at), text);
  if (!written) return null;
  const entries = Object.keys(vault.items).length;
  const exported = (checked: boolean) => track(EVENT.BACKUP_EXPORTED, { location: written.place, entry_range: entryRange(entries), checked });
  try {
    if (Object.keys(openBackup(checkBackup(written.readBack), vaultKey).vault.items).length !== entries) throw new Error();
  } catch {
    exported(false);
    throw new BackupError('The saved file couldn’t be read back, so it may be incomplete. Try again, or choose another place.');
  }
  exported(true);
  await session.getState().noteBackup(entries);
  return { entries };
}

/** Lets the person pick a backup and checks it; null if they cancelled. */
export async function chooseBackup(): Promise<CheckedBackup | null> {
  const text = await pickBackupFile();
  return text === null ? null : checkBackup(text);
}

/** Makes a checked, opened backup this phone's vault (a new phone). A new password replaces the backup's. */
export async function restoreBackup(backup: CheckedBackup, vaultKey: Uint8Array, newPassword?: string) {
  const { vault, settings } = openBackup(backup, vaultKey);
  await vaultDisk.write(backup.header.vaultId, vault);
  applySettings(settings);
  await session.getState().restore(backup.header, vaultKey, newPassword);
  await session.getState().noteBackup(backup.header.entryCount);
}

/**
 * Updates this phone from another phone's backup of the same vault. `passwordChanged` says the backup carries a
 * newer master password, which the phone should ask for once (`adoptPassword`) and then use.
 */
export async function updateFromBackup(backup: CheckedBackup) {
  const saved = session.getState().savedVault();
  if (backup.header.vaultId !== saved.vaultId) throw new BackupError('This backup is from a different vault.');
  const vaultKey = openKey();
  const incoming = openBackup(backup, vaultKey).vault;
  const local = (await vaultDisk.read(saved.vaultId)) ?? { revision: 0, items: {}, groups: {}, labels: {} };
  const { vault, ...summary } = mergeVaults(local, incoming, vaultKey, new Date());
  await vaultDisk.write(saved.vaultId, vault);
  track(EVENT.UPDATED_FROM_BACKUP, { added: changeRange(summary.added), updated: changeRange(summary.updated), trashed: changeRange(summary.removed) });
  await reloadVault();
  await session.getState().adoptRecoveryKey(backup.header);
  const passwordChanged = backup.header.passwordChangedAt > saved.passwordChangedAt && backup.header.wrappedVaultKey !== saved.wrappedVaultKey;
  return { ...summary, passwordChanged };
}

/** Whether a backup is of a different vault from this phone's, so it can only replace it, not be merged. */
export const isOtherVault = (backup: CheckedBackup) => backup.header.vaultId !== session.getState().savedVault().vaultId;

/**
 * Replaces this phone's vault with a backup of a different vault, opened with that backup's master password. The
 * backup is written first and the phone switches to it only then, so a failure part-way leaves the old vault as it
 * was; the old vault's data is deleted last. Fingerprint unlock is turned off: its key opened the old vault.
 */
export async function replaceWithBackup(backup: CheckedBackup, password: string) {
  const restored = (result: 'success' | 'failed checks' | 'wrong password') => track(EVENT.BACKUP_RESTORED, { unlocked_with: 'master password', result });
  let vaultKey: Uint8Array;
  try {
    vaultKey = unlockBackup(backup, password);
  } catch (e) {
    restored('wrong password');
    throw e;
  }
  const old = session.getState().savedVault().vaultId;
  try {
    const { vault, settings } = openBackup(backup, vaultKey);
    await vaultDisk.write(backup.header.vaultId, vault);
    await session.getState().restore(backup.header, vaultKey);
    applySettings(settings);
  } catch (e) {
    if (session.getState().vaultKey !== vaultKey) wipe(vaultKey);
    restored('failed checks');
    throw e;
  }
  restored('success');
  if (old !== backup.header.vaultId) await vaultDisk.remove(old);
  useLabelFilter.getState().clear();
  await session.getState().noteBackup(backup.header.entryCount);
  await reloadVault();
}

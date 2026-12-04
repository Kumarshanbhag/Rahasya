import { BACKUP } from '@rahasya/config';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import { pauseAutoLock } from '@/features/session/auto-lock';
import { BackupError } from './backup';

/**
 * Android: saves through the system's folder picker (Google Drive, Downloads, a USB stick), which needs no
 * internet permission, then reads the file back so it can be checked. null when the person cancels.
 */
export async function saveBackupFile(name: string, text: string) {
  // The picker sends the app to the background; the vault mustn't lock under it.
  return pauseAutoLock(async () => {
    let folder: Directory;
    try {
      folder = await Directory.pickDirectoryAsync();
    } catch {
      return null; // cancelled, or no folder chosen
    }
    const file = folder.createFile(name, 'application/octet-stream');
    file.write(text);
    return { readBack: await file.text(), place: placeOf(folder.uri) };
  });
}

/** Where a folder from the system picker lives, told apart by the app that provides it (for analytics only). */
export function placeOf(uri: string): 'drive' | 'downloads' | 'other' {
  if (uri.includes('com.google.android.apps.docs')) return 'drive';
  if (uri.includes('providers.downloads') || /primary(%3A|:)Download/i.test(uri)) return 'downloads';
  return 'other';
}

/** Lets the person pick a backup file and reads it; null when they cancel. */
export async function pickBackupFile() {
  return pauseAutoLock(async () => {
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
    if (picked.canceled) return null;
    const file = new File(picked.assets[0]!.uri);
    try {
      if ((file.size ?? 0) > BACKUP.maxFileBytes) throw new BackupError('This file is too large to be a Rahasya backup.');
      return await file.text();
    } finally {
      file.delete(); // the picker's copy in the app's cache
    }
  });
}

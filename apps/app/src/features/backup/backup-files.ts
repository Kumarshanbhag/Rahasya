import { BACKUP } from '@rahasya/config';
import * as DocumentPicker from 'expo-document-picker';
import { BackupError } from './backup';

// Android uses backup-files.native.ts. In the browser preview a backup is downloaded and uploaded instead.

/** Downloads the file; the browser saves it as is, so the text checked is the text written. */
export async function saveBackupFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { readBack: text, place: 'downloads' as const };
}

export async function pickBackupFile() {
  const picked = await DocumentPicker.getDocumentAsync({ multiple: false });
  if (picked.canceled) return null;
  const file = picked.assets[0]!.file;
  if (!file) return null;
  if (file.size > BACKUP.maxFileBytes) throw new BackupError('This file is too large to be a Rahasya backup.');
  return file.text();
}

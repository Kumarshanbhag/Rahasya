import { CLIPBOARD_CLEAR_MS } from '@rahasya/config';
import { showCopied } from '@rahasya/motion';
import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';
import { copySensitive } from './device-guard';

/**
 * Copies a secret and wipes it from the clipboard 30 seconds later. On Android the app's own module does both: the
 * clip is marked sensitive (hidden from the clipboard preview on Android 13 and later), and the clear is scheduled
 * outside JavaScript, so it happens even while you are pasting in another app. Elsewhere (the browser preview, or a
 * build without the module) a timer here clears it, unless something else was copied since; that timer only runs
 * while Rahasya is open.
 */
export async function copySecret(value: string) {
  // The pill at the top counts down the same 30 s, then says the clipboard was cleared.
  if (copySensitive) {
    await copySensitive(value);
    showCopied();
    return;
  }
  await Clipboard.setStringAsync(value);
  showCopied();
  setTimeout(async () => {
    // Reading the clipboard on the web asks the user for permission, so there it is cleared unconditionally.
    if (Platform.OS === 'web' || (await Clipboard.getStringAsync()) === value) await Clipboard.setStringAsync('');
  }, CLIPBOARD_CLEAR_MS);
}

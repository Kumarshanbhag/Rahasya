import { CLIPBOARD_CLEAR_MS } from '@rahasya/config';
import { showCopied } from '@rahasya/motion';
import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';
import { copySensitive } from './device-guard';

/**
 * Copies a secret and wipes it from the clipboard 30 seconds later, unless something else was copied since. On
 * Android the clip is marked sensitive, so Android 13 and later never show it in the clipboard preview.
 */
export async function copySecret(value: string) {
  await (copySensitive ? copySensitive(value) : Clipboard.setStringAsync(value));
  // The pill at the top counts down the same 30 s, then says the clipboard was cleared.
  showCopied();
  setTimeout(async () => {
    // Reading the clipboard on the web asks the user for permission, so there it is cleared unconditionally.
    if (Platform.OS === 'web' || (await Clipboard.getStringAsync()) === value) await Clipboard.setStringAsync('');
  }, CLIPBOARD_CLEAR_MS);
}

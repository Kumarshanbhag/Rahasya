import { fromBase64, toBase64 } from '@rahasya/crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import type { Biometrics } from './device-store.types';
import { pauseAutoLock } from './lock-pause';

// The vault key for fingerprint unlock, in Android secure storage (encrypted by a Keystore key). Android's standard
// fingerprint prompt guards reading it. Owner's decision (2026-12-03): simpler and more reliable across phones
// than a Keystore key that only a fingerprint can unlock, at the cost that adding a new fingerprint to the phone
// no longer switches fingerprint unlock off by itself.
const KEY = 'rahasya.fingerprint-key.v2';
// Left by builds that tied the key to the fingerprint itself; deleted whenever fingerprint unlock is turned off.
const OLD_KEY = 'rahasya.fingerprint-key';

// Android shows one fingerprint prompt at a time and refuses a second while one is open. So prompts wait their
// turn here, and auto-lock is paused while one is up: on many phones the prompt sends the app to the background,
// which would otherwise lock the vault behind it.
let turn: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(prompt: () => Promise<T>): Promise<T> {
  const run = turn.then(
    () => pauseAutoLock(prompt),
    () => pauseAutoLock(prompt),
  );
  turn = run.catch(() => undefined);
  return run;
}

/**
 * Android's fingerprint prompt: fingerprint only (no PIN or pattern), strong sensors only. Asked for while the app
 * is in the background (the vault locks the moment the app is left), Android drops the prompt without ever
 * answering, and every later prompt would wait behind it forever; so that counts as cancelled straight away.
 */
const ask = async (reason: string, cancelLabel = 'Use master password'): Promise<LocalAuthentication.LocalAuthenticationResult> => {
  if (AppState.currentState !== 'active') return { success: false, error: 'app_cancel' };
  return LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel, disableDeviceFallback: true, biometricsSecurityLevel: 'strong' });
};

/** The person closed the prompt, or the system did (another app, the screen going off): not a failed fingerprint. */
const CANCELLED = new Set(['user_cancel', 'system_cancel', 'app_cancel', 'user_fallback']);

/** Android: the vault key in secure storage, read only after Android's fingerprint prompt succeeds. */
export const biometrics: Biometrics = {
  async available() {
    const [hardware, enrolled, level] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    return hardware && enrolled && level === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG;
  },
  store: (vaultKey) =>
    oneAtATime(async () => {
      const result = await ask('Turn on fingerprint unlock', 'Cancel');
      if (!result.success) {
        throw new Error(
          CANCELLED.has(result.error)
            ? 'Fingerprint unlock wasn’t turned on: the fingerprint check was cancelled.'
            : 'Fingerprint unlock couldn’t be turned on. Try again.',
        );
      }
      await SecureStore.setItemAsync(KEY, toBase64(vaultKey));
    }),
  release: () =>
    oneAtATime(async () => {
      const result = await ask('Unlock Rahasya');
      if (!result.success) return CANCELLED.has(result.error) ? 'cancelled' : 'failed';
      const value = await SecureStore.getItemAsync(KEY);
      return value ? fromBase64(value) : 'changed';
    }),
  confirm: (reason) => oneAtATime(async () => (await ask(reason)).success),
  forget: () =>
    oneAtATime(async () => {
      await SecureStore.deleteItemAsync(KEY);
      await SecureStore.deleteItemAsync(OLD_KEY, { requireAuthentication: true }).catch(() => undefined);
    }),
};

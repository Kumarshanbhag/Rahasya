import { fromBase64, toBase64 } from '@rahasya/crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import type { Biometrics } from './device-store.types';

const KEY = 'rahasya.fingerprint-key';
// requireAuthentication: Android makes a Keystore key that only a strong biometric unlocks, for each use, and
// destroys it if fingerprints are added or removed.
// TODO(spec): StrongBox is asked for "when the phone has it"; expo-secure-store doesn't request it yet.
const guarded = (prompt: string): SecureStore.SecureStoreOptions => ({ requireAuthentication: true, authenticationPrompt: prompt });

/** Android: the vault key in the Keystore, released by a strong fingerprint. */
export const biometrics: Biometrics = {
  async available() {
    const [hardware, enrolled, level] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
    ]);
    return hardware && enrolled && level === LocalAuthentication.SecurityLevel.BIOMETRIC_STRONG && SecureStore.canUseBiometricAuthentication();
  },
  store: (vaultKey) => SecureStore.setItemAsync(KEY, toBase64(vaultKey), guarded('Turn on fingerprint unlock')),
  async release() {
    try {
      const value = await SecureStore.getItemAsync(KEY, guarded('Unlock Rahasya'));
      return value ? fromBase64(value) : 'changed';
    } catch (e) {
      return /cancel/i.test((e as Error).message) ? 'cancelled' : 'failed';
    }
  },
  async confirm(reason) {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Use master password',
      disableDeviceFallback: true,
      biometricsSecurityLevel: 'strong',
    });
    return result.success;
  },
  forget: () => SecureStore.deleteItemAsync(KEY, { requireAuthentication: true }),
};

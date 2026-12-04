import { ready, toBase64 } from '@rahasya/crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { biometrics } from '../fingerprint.native';
import { autoLockPaused } from '../lock-pause';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(async () => {}), deleteItemAsync: jest.fn(async () => {}) }));
jest.mock('expo-local-authentication', () => ({ authenticateAsync: jest.fn() }));

const ok = { success: true } as const;
const failed = (error: string) => ({ success: false, error }) as LocalAuthentication.LocalAuthenticationResult;

beforeAll(() => ready());
beforeEach(() => jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValue(ok));

it('asks for a fingerprint, then keeps the key in secure storage', async () => {
  await biometrics.store(new Uint8Array(32).fill(1));
  expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledWith(
    expect.objectContaining({ disableDeviceFallback: true, biometricsSecurityLevel: 'strong' }),
  );
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('rahasya.fingerprint-key.v2', toBase64(new Uint8Array(32).fill(1)));
});

it('keeps nothing when the fingerprint check doesn’t pass, and says why', async () => {
  jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValueOnce(failed('user_cancel'));
  await expect(biometrics.store(new Uint8Array(32))).rejects.toThrow('Fingerprint unlock wasn’t turned on: the fingerprint check was cancelled.');
  jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValueOnce(failed('lockout'));
  await expect(biometrics.store(new Uint8Array(32))).rejects.toThrow('Fingerprint unlock couldn’t be turned on. Try again.');
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
});

it('gives the key back only after a fingerprint; tells cancelled, failed and missing apart', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(toBase64(new Uint8Array(32).fill(2)));
  expect(await biometrics.release()).toEqual(new Uint8Array(32).fill(2));
  jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValueOnce(failed('user_cancel'));
  expect(await biometrics.release()).toBe('cancelled');
  jest.mocked(LocalAuthentication.authenticateAsync).mockResolvedValueOnce(failed('lockout'));
  expect(await biometrics.release()).toBe('failed');
  expect(SecureStore.getItemAsync).toHaveBeenCalledTimes(1);
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(null);
  expect(await biometrics.release()).toBe('changed');
});

it('shows one prompt at a time, keeping the vault from auto-locking while it is up', async () => {
  let close!: (r: LocalAuthentication.LocalAuthenticationResult) => void;
  jest.mocked(LocalAuthentication.authenticateAsync).mockReturnValueOnce(new Promise((resolve) => (close = resolve)));
  const first = biometrics.confirm('Confirm it’s you');
  const second = biometrics.confirm('Confirm it’s you');
  await Promise.resolve();
  expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(1);
  expect(autoLockPaused()).toBe(true);
  close(ok);
  expect(await first).toBe(true);
  expect(await second).toBe(true);
  expect(LocalAuthentication.authenticateAsync).toHaveBeenCalledTimes(2);
  expect(autoLockPaused()).toBe(false);
});

it('never asks while the app is in the background, where Android would drop the prompt and never answer', async () => {
  const state = jest.replaceProperty(AppState, 'currentState', 'background');
  expect(await biometrics.release()).toBe('cancelled');
  expect(LocalAuthentication.authenticateAsync).not.toHaveBeenCalled();
  state.restore();
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce(toBase64(new Uint8Array(32).fill(3)));
  expect(await biometrics.release()).toEqual(new Uint8Array(32).fill(3));
});

it('turning it off removes the key, and any left by older builds', async () => {
  await biometrics.forget();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('rahasya.fingerprint-key.v2');
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('rahasya.fingerprint-key', { requireAuthentication: true });
});

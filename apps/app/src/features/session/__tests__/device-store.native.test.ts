import * as SecureStore from 'expo-secure-store';
import { deviceStore } from '../device-store.native';
import type { SavedVault } from '../device-store.types';

jest.mock('expo-secure-store', () => {
  const values = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => values.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void values.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void values.delete(k)),
  };
});

const account: SavedVault = {
  vaultId: 'v1',
  kdfSalt: 'AAECAwQFBgcICQoLDA0ODw==',
  kdfParams: { memoryKiB: 65536, iterations: 3, parallelism: 1 },
  wrappedVaultKey: 'AQE=',
  passwordChangedAt: '2026-12-01T00:00:00.000Z',
  keyCheck: 'AQE=',
  createdAt: '2026-12-01T00:00:00.000Z',
  fingerprint: false,
  passwordTypedAt: 0,
  bootTime: null,
  failedUnlocks: 0,
  waitUntil: 0,
  failedFingerprints: 0,
};

it('keeps the vault record in Android secure storage between launches', async () => {
  expect(await deviceStore.read()).toBeNull();
  await deviceStore.save(account);
  expect(await deviceStore.read()).toEqual(account);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith('rahasya.vault-record', JSON.stringify(account));
});

it('forgets the record when asked', async () => {
  await deviceStore.save(account);
  await deviceStore.forget();
  expect(await deviceStore.read()).toBeNull();
});

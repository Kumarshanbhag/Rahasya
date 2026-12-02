import * as SecureStore from 'expo-secure-store';
import type { DeviceStore, SavedVault } from './device-store.types';

const KEY = 'rahasya.vault-record';

/** Android: secure storage, encrypted by a key held in the Android Keystore. */
export const deviceStore: DeviceStore = {
  async read() {
    const saved = await SecureStore.getItemAsync(KEY);
    return saved ? (JSON.parse(saved) as SavedVault) : null;
  },
  save: (vault) => SecureStore.setItemAsync(KEY, JSON.stringify(vault)),
  forget: () => SecureStore.deleteItemAsync(KEY),
};

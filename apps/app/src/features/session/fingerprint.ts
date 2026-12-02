import type { Biometrics } from './device-store.types';

// Android uses fingerprint.native.ts. The browser preview has no fingerprint: the master password does everything.
export const biometrics: Biometrics = {
  available: async () => false,
  store: async () => {
    throw new Error('Fingerprint unlock needs the Android app');
  },
  release: async () => 'failed',
  confirm: async () => false,
  forget: async () => {},
};

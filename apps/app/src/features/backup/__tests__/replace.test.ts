import { CRYPTO } from '@rahasya/config';
import { createAccountKeys, ready, sealJson, toBase64 } from '@rahasya/crypto';
import { session } from '@/features/session';
import type { SavedVault } from '@/features/session/device-store.types';
import type { StoredVault } from '@/features/vault/vault-disk';
import { vaultDisk } from '@/features/vault/vault-disk';
import { checkBackup, writeBackup } from '../backup';
import { replaceWithBackup } from '../backup-actions';

// The real session, on an in-memory phone; the real storage interface, in memory too.
jest.mock('@/features/session', () => {
  const { createSession } = jest.requireActual('@/features/session/session');
  const { CRYPTO: C } = jest.requireActual('@rahasya/config');
  let record: unknown = null;
  const device = { read: async () => record, save: async (v: unknown) => void (record = v), forget: async () => void (record = null) };
  const biometrics = {
    available: async () => false,
    store: async () => {},
    release: async () => 'failed',
    confirm: async () => false,
    forget: jest.fn(async () => {}),
  };
  return { session: createSession({ device, biometrics, kdfParams: { memoryKiB: C.argon2Min.memoryKiB, iterations: 1, parallelism: 1 } }) };
});
jest.mock('@/features/vault/vault-disk', () => {
  const files = new Map<string, unknown>();
  return {
    files,
    vaultDisk: {
      read: async (id: string) => files.get(id) ?? null,
      write: async (id: string, v: unknown) => void files.set(id, v),
      remove: async (id: string) => void files.delete(id),
    },
  };
});
jest.mock('@/features/vault', () => ({ reloadVault: jest.fn(async () => {}) }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

const FAST = { memoryKiB: CRYPTO.argon2Min.memoryKiB, iterations: 1, parallelism: 1 };
const files = (jest.requireMock('@/features/vault/vault-disk') as { files: Map<string, StoredVault> }).files;

/** A backup of a different vault, made on another phone with its own master password. */
function otherVaultBackup(password: string) {
  const keys = createAccountKeys(password, FAST);
  const saved = {
    vaultId: 'other-vault',
    kdfSalt: toBase64(keys.kdfSalt),
    kdfParams: FAST,
    wrappedVaultKey: toBase64(keys.wrappedVaultKey),
    passwordChangedAt: '2026-11-01T00:00:00.000Z',
    keyCheck: toBase64(sealJson(keys.vaultKey, 'rahasya')),
  } as SavedVault;
  const vault: StoredVault = { revision: 1, items: {}, groups: {}, labels: {} };
  return checkBackup(writeBackup({ saved, vault, vaultKey: keys.vaultKey, settings: {}, device: 'other phone', at: new Date() }));
}

beforeAll(() => ready());

it('a wrong password changes nothing; the right one switches to the backup, then deletes the old vault', async () => {
  await session.getState().setUp('orbit candle mango thunder');
  const mine = session.getState().vaultId!;
  await vaultDisk.write(mine, { revision: 1, items: {}, groups: {}, labels: {} });
  const backup = otherVaultBackup('the other vault password');

  await expect(replaceWithBackup(backup, 'not the password')).rejects.toThrow('Incorrect master password for this backup.');
  expect(session.getState().vaultId).toBe(mine);
  expect(files.has(mine)).toBe(true);

  await replaceWithBackup(backup, 'the other vault password');
  expect(session.getState()).toMatchObject({ status: 'unlocked', vaultId: 'other-vault' });
  expect(files.has('other-vault')).toBe(true);
  expect(files.has(mine)).toBe(false);

  session.getState().lock();
  await session.getState().unlock('the other vault password');
  expect(session.getState().status).toBe('unlocked');
});

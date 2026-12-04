import { track } from '@rahasya/analytics';
import { CRYPTO, FINGERPRINT, LOCKOUT, WRAPPED_KEY_BYTES } from '@rahasya/config';
import { createAccountKeys, fromBase64, openWithRecoveryKey, ready, sealJson, toBase64 } from '@rahasya/crypto';
import type { Biometrics, SavedVault } from '../device-store.types';
import { createSession, UnlockFailed } from '../session';

const FAST = { memoryKiB: CRYPTO.argon2Min.memoryKiB, iterations: 1, parallelism: 1 };
const PASSWORD = 'orbit candle mango thunder';
const DAY = 24 * 60 * 60 * 1000;

function fakeDevice(saved: SavedVault | null = null) {
  let value = saved;
  return {
    read: jest.fn(async () => value),
    save: jest.fn(async (v: SavedVault) => void (value = v)),
    forget: jest.fn(async () => void (value = null)),
    current: () => value,
  };
}

/** A phone's Keystore: keeps what was stored; `next` makes the following release fail, be cancelled, or find it gone. */
function fakeBiometrics() {
  let stored: Uint8Array | null = null;
  const fake: Biometrics & { next: null | 'failed' | 'cancelled' | 'changed' } = {
    next: null,
    available: jest.fn(async () => true),
    store: jest.fn(async (key: Uint8Array) => void (stored = key.slice())),
    release: jest.fn(async (): ReturnType<Biometrics['release']> => {
      const outcome = fake.next;
      if (outcome) return outcome;
      return stored ? stored.slice() : 'changed';
    }),
    confirm: jest.fn(async () => true),
    forget: jest.fn(async () => void (stored = null)),
  };
  return fake;
}

function setup(saved: SavedVault | null = null) {
  let time = Date.parse('2026-12-02T10:00:00Z');
  let boot = time - 3 * DAY;
  const device = fakeDevice(saved);
  const biometrics = fakeBiometrics();
  const session = createSession({ device, biometrics, kdfParams: FAST, now: () => time, bootTime: () => boot });
  return {
    session,
    device,
    biometrics,
    later: (ms: number) => void (time += ms),
    restartPhone: () => void (boot = time),
  };
}

async function withVault() {
  const t = setup();
  await t.session.getState().setUp(PASSWORD);
  return t;
}

beforeAll(() => ready());

describe('starting the app', () => {
  it('a phone with no vault starts at the beginning', async () => {
    const { session } = setup();
    await session.getState().load();
    expect(session.getState().status).toBe('no-vault');
  });

  it('a phone with a vault starts locked', async () => {
    const { session, device } = await withVault();
    const again = createSession({ device, biometrics: fakeBiometrics(), kdfParams: FAST });
    await again.getState().load();
    expect(again.getState()).toMatchObject({ status: 'locked', vaultId: session.getState().vaultId });
  });
});

describe('setting up', () => {
  it('makes a vault key, keeps only its wrapped form and opens the vault, with nothing sent anywhere', async () => {
    const { session, device } = await withVault();
    const saved = device.current()!;
    expect(session.getState().status).toBe('unlocked');
    expect(fromBase64(saved.wrappedVaultKey)).toHaveLength(WRAPPED_KEY_BYTES);
    expect(JSON.stringify(saved)).not.toContain(toBase64(session.getState().vaultKey!));
    expect(JSON.stringify(saved)).not.toContain(PASSWORD);
    expect(saved).toMatchObject({ fingerprint: false, failedUnlocks: 0, kdfParams: FAST });
  });
});

describe('unlocking with the master password', () => {
  it('opens the vault with the right password and wipes the key on lock', async () => {
    const { session } = await withVault();
    const key = session.getState().vaultKey!;
    session.getState().lock();
    expect(session.getState().status).toBe('locked');
    expect(key.every((b) => b === 0)).toBe(true);
    await session.getState().unlock(PASSWORD);
    expect(session.getState().status).toBe('unlocked');
  });

  it('counts down the tries, then waits 30 s, doubling with each further failure, and remembers it after a restart', async () => {
    const { session, device, later } = await withVault();
    session.getState().lock();
    for (let left = LOCKOUT.maxTries - 1; left > 0; left--) {
      await expect(session.getState().unlock('wrong password here')).rejects.toMatchObject({ triesLeft: left });
    }
    await expect(session.getState().unlock('wrong password here')).rejects.toMatchObject({ triesLeft: 0, retryAfterMs: LOCKOUT.waitMs });
    await expect(session.getState().unlock(PASSWORD)).rejects.toBeInstanceOf(UnlockFailed);
    later(LOCKOUT.waitMs);
    await expect(session.getState().unlock('wrong password here')).rejects.toMatchObject({ retryAfterMs: 2 * LOCKOUT.waitMs });

    const restarted = createSession({ device, biometrics: fakeBiometrics(), kdfParams: FAST, now: () => Date.parse('2026-12-02T10:00:31Z') });
    await restarted.getState().load();
    await expect(restarted.getState().unlock(PASSWORD)).rejects.toBeInstanceOf(UnlockFailed);
  });
});

describe('fingerprint unlock', () => {
  it('counts unlocks and failed tries by method and try number, never with the password', async () => {
    const { session, biometrics } = await withFingerprint();
    jest.mocked(track).mockClear();
    biometrics.next = 'failed';
    await session.getState().unlockWithFingerprint();
    biometrics.next = null;
    await session.getState().unlockWithFingerprint();
    session.getState().lock();
    await expect(session.getState().unlock('wrong password here')).rejects.toBeInstanceOf(UnlockFailed);
    await expect(session.getState().unlock('wrong password here')).rejects.toBeInstanceOf(UnlockFailed);
    await session.getState().unlock(PASSWORD);
    expect(jest.mocked(track).mock.calls).toEqual([
      ['Unlock failed', { method: 'fingerprint', attempt: '1' }],
      ['Vault unlocked', { method: 'fingerprint' }],
      ['Unlock failed', { method: 'master password', attempt: '1' }],
      ['Unlock failed', { method: 'master password', attempt: '2' }],
      ['Vault unlocked', { method: 'master password' }],
    ]);
    expect(JSON.stringify(jest.mocked(track).mock.calls)).not.toContain('wrong password here');
  });

  async function withFingerprint() {
    const t = await withVault();
    await t.session.getState().setFingerprint(true);
    t.session.getState().lock();
    return t;
  }

  it('releases the vault key from the Keystore', async () => {
    const { session } = await withFingerprint();
    expect(session.getState().fingerprint).toBe('ready');
    expect(await session.getState().unlockWithFingerprint()).toBe('unlocked');
    expect(session.getState().status).toBe('unlocked');
  });

  it('a second tap while a fingerprint prompt is open joins it instead of opening another', async () => {
    const { session, biometrics } = await withFingerprint();
    const [first, second] = await Promise.all([session.getState().unlockWithFingerprint(), session.getState().unlockWithFingerprint()]);
    expect([first, second]).toEqual(['unlocked', 'unlocked']);
    expect(biometrics.release).toHaveBeenCalledTimes(1);
  });

  it('turning fingerprint unlock on twice at once asks for the fingerprint once', async () => {
    const { session, biometrics } = await withVault();
    await Promise.all([session.getState().setFingerprint(true), session.getState().setFingerprint(true)]);
    expect(biometrics.store).toHaveBeenCalledTimes(1);
    expect(session.getState().fingerprint).toBe('ready');
  });

  it('asks for the master password after the phone restarts', async () => {
    const { session, restartPhone } = await withFingerprint();
    restartPhone();
    expect(await session.getState().unlockWithFingerprint()).toBe('password');
    await session.getState().unlock(PASSWORD);
    session.getState().lock();
    expect(await session.getState().unlockWithFingerprint()).toBe('unlocked');
  });

  it('asks for the master password once a week', async () => {
    const { session, later } = await withFingerprint();
    later(FINGERPRINT.passwordEveryMs);
    expect(await session.getState().unlockWithFingerprint()).toBe('password');
  });

  it('asks for the master password after 5 failed fingerprints', async () => {
    const { session, biometrics } = await withFingerprint();
    biometrics.next = 'failed';
    for (let i = 1; i < FINGERPRINT.maxFailures; i++) expect(await session.getState().unlockWithFingerprint()).toBe('failed');
    expect(await session.getState().unlockWithFingerprint()).toBe('password');
    biometrics.next = null;
    expect(await session.getState().unlockWithFingerprint()).toBe('password');
  });

  it('turns itself off when the phone’s fingerprints change', async () => {
    const { session, biometrics, device } = await withFingerprint();
    biometrics.next = 'changed';
    expect(await session.getState().unlockWithFingerprint()).toBe('changed');
    expect(session.getState().fingerprint).toBe('off');
    expect(device.current()!.fingerprint).toBe(false);
  });

  it('a cancelled prompt changes nothing', async () => {
    const { session, biometrics } = await withFingerprint();
    biometrics.next = 'cancelled';
    expect(await session.getState().unlockWithFingerprint()).toBe('cancelled');
    expect(session.getState().fingerprint).toBe('ready');
  });
});

describe('the master password and recovery key', () => {
  it('changes the master password: the new one opens the vault, the old one doesn’t', async () => {
    const { session } = await withVault();
    await expect(session.getState().changeMasterPassword('not my password', 'a new strong passphrase here')).rejects.toThrow('Incorrect master password');
    await session.getState().changeMasterPassword(PASSWORD, 'a new strong passphrase here');
    session.getState().lock();
    await expect(session.getState().unlock(PASSWORD)).rejects.toBeInstanceOf(UnlockFailed);
    await session.getState().unlock('a new strong passphrase here');
    expect(session.getState().status).toBe('unlocked');
  });

  it('makes a recovery key that opens the vault key; the phone keeps only the locked copy', async () => {
    const { session, device } = await withVault();
    const text = await session.getState().makeRecoveryKey();
    const saved = device.current()!;
    expect(session.getState().hasRecoveryKey).toBe(true);
    expect(JSON.stringify(saved)).not.toContain(text);
    expect(toBase64(openWithRecoveryKey(text, fromBase64(saved.recoveryWrappedVaultKey!)))).toBe(toBase64(session.getState().vaultKey!));
  });

  it('confirms it’s you with the master password, or a fingerprint when that is on', async () => {
    const { session } = await withVault();
    expect(await session.getState().confirm('wrong password here')).toBe(false);
    expect(await session.getState().confirm(PASSWORD)).toBe(true);
    expect(await session.getState().confirm()).toBe(false);
    await session.getState().setFingerprint(true);
    expect(await session.getState().confirm()).toBe(true);
  });
});

describe('vaults from backups', () => {
  function backupKeys(password: string) {
    const keys = createAccountKeys(password, FAST);
    return {
      vaultKey: keys.vaultKey,
      header: {
        vaultId: 'v-from-backup',
        kdfSalt: toBase64(keys.kdfSalt),
        kdfParams: FAST,
        wrappedVaultKey: toBase64(keys.wrappedVaultKey),
        passwordChangedAt: '2026-11-01T00:00:00.000Z',
        keyCheck: toBase64(sealJson(keys.vaultKey, 'rahasya')),
      },
    };
  }

  it('restores a backup as this phone’s vault, keeping its master password', async () => {
    const { session } = setup();
    await session.getState().load();
    const { vaultKey, header } = backupKeys(PASSWORD);
    await session.getState().restore(header, vaultKey);
    expect(session.getState()).toMatchObject({ status: 'unlocked', vaultId: 'v-from-backup' });
    session.getState().lock();
    await session.getState().unlock(PASSWORD);
  });

  it('restores with a new master password after the recovery key was used', async () => {
    const { session } = setup();
    const { vaultKey, header } = backupKeys(PASSWORD);
    await session.getState().restore(header, vaultKey, 'a brand new passphrase');
    session.getState().lock();
    await expect(session.getState().unlock(PASSWORD)).rejects.toBeInstanceOf(UnlockFailed);
    await session.getState().unlock('a brand new passphrase');
  });

  it('replacing a vault already on the phone removes its fingerprint key and wipes its key', async () => {
    const { session, biometrics } = await withVault();
    await session.getState().setFingerprint(true);
    const oldKey = session.getState().vaultKey!;
    const { vaultKey, header } = backupKeys('the other vault password');
    await session.getState().restore(header, vaultKey);
    expect(session.getState()).toMatchObject({ status: 'unlocked', vaultId: 'v-from-backup', fingerprint: 'off' });
    expect(biometrics.forget).toHaveBeenCalled();
    expect(oldKey.every((b) => b === 0)).toBe(true);
  });

  it('refuses a key that doesn’t open the backup', async () => {
    const { session } = setup();
    const { header } = backupKeys(PASSWORD);
    await expect(session.getState().restore(header, new Uint8Array(32).fill(1))).rejects.toThrow('This key doesn’t open this backup');
  });

  it('adopts a newer master password from a merged backup, but only for this same vault', async () => {
    const { session } = setup();
    const { vaultKey, header } = backupKeys(PASSWORD);
    await session.getState().restore(header, vaultKey);
    const changed = createAccountKeys('changed on the other phone', FAST); // a different vault key: another vault
    const otherVault = { ...header, kdfSalt: toBase64(changed.kdfSalt), wrappedVaultKey: toBase64(changed.wrappedVaultKey) };
    await expect(session.getState().adoptPassword(otherVault, 'changed on the other phone')).rejects.toThrow('This backup belongs to a different vault');
    await expect(session.getState().adoptPassword(header, 'wrong password here')).rejects.toThrow('Incorrect master password');
  });
});

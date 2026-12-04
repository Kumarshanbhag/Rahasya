import { attemptNumber, EVENT, track } from '@rahasya/analytics';
import { BACKUP, CRYPTO, FINGERPRINT, LOCKOUT } from '@rahasya/config';
import {
  createAccountKeys,
  createRecoveryKey,
  fromBase64,
  type KdfParams,
  openJson,
  randomId,
  ready,
  rewrapVaultKey,
  sealJson,
  toBase64,
  unlockVault,
  wipe,
  WrongPasswordError,
} from '@rahasya/crypto';
import { createStore } from 'zustand/vanilla';
import type { Biometrics, DeviceStore, SavedVault } from './device-store.types';
import { UnlockFailed } from './unlock-failed';

export { UnlockFailed };

/**
 * no-vault: nothing on this phone yet (set up a new vault, or restore a backup).
 * locked: a vault is here; the master password or a fingerprint opens it.
 * unlocked: the vault key is in memory and the vault is open.
 */
export type SessionStatus = 'loading' | 'no-vault' | 'locked' | 'unlocked';

/**
 * Whether a fingerprint can open the vault right now, and if not, why: it's off; the phone restarted; the master
 * password hasn't been typed for 7 days; or too many fingerprints failed.
 */
export type FingerprintState = 'off' | 'ready' | 'restarted' | 'expired' | 'too-many';

export type FingerprintResult = 'unlocked' | 'cancelled' | 'failed' | 'changed' | 'password';

/** The parts of a backup that describe the master password and recovery key it was made with. */
export type BackupKeys = Pick<SavedVault, 'vaultId' | 'kdfSalt' | 'kdfParams' | 'wrappedVaultKey' | 'passwordChangedAt' | 'keyCheck'> &
  Pick<SavedVault, 'recoveryWrappedVaultKey' | 'recoveryChangedAt'>;

type SessionState = {
  status: SessionStatus;
  vaultId?: string;
  /** Only ever in memory; locking wipes it. */
  vaultKey?: Uint8Array;
  fingerprint: FingerprintState;
  hasRecoveryKey: boolean;
  lastBackup?: { at: string; entries: number };
  backupSnoozedUntil?: number;
  load(): Promise<void>;
  /** Sets up a new vault on this phone with the master password, and opens it. */
  setUp(password: string): Promise<void>;
  /** Throws UnlockFailed with the tries left, or how long to wait. */
  unlock(password: string): Promise<void>;
  unlockWithFingerprint(): Promise<FingerprintResult>;
  lock(): void;
  /** Whether this phone has a strong fingerprint sensor with a fingerprint enrolled. */
  fingerprintAvailable(): Promise<boolean>;
  setFingerprint(on: boolean): Promise<void>;
  /** Checks the current password, then re-wraps the vault key under the new one. Throws "Incorrect master password". */
  changeMasterPassword(current: string, next: string): Promise<void>;
  /** Makes a new recovery key (replacing any earlier one on this phone) and returns it, to be shown once. */
  makeRecoveryKey(): Promise<string>;
  /** Asks for a fingerprint, or checks the master password if one is given: used before exporting or merging. */
  confirm(password?: string): Promise<boolean>;
  /** A copy of what the phone keeps about its vault, for writing a backup. */
  savedVault(): SavedVault;
  /**
   * A restored backup becomes this phone's vault, replacing any vault that was here: its fingerprint key is removed
   * and its key wiped. With a new password (after using the recovery key), it replaces the backup's.
   */
  restore(keys: BackupKeys, vaultKey: Uint8Array, newPassword?: string): Promise<void>;
  /** A newer master password found in a backup being merged: checks it opens this same vault, then uses it here too. */
  adoptPassword(keys: BackupKeys, password: string): Promise<void>;
  /** A newer recovery key found in a backup being merged is used here too. */
  adoptRecoveryKey(keys: BackupKeys): Promise<void>;
  noteBackup(entries: number): Promise<void>;
  snoozeBackupReminder(): Promise<void>;
};

type Deps = {
  device: DeviceStore;
  biometrics: Biometrics;
  /** When the phone last started; null where that can't be known (the browser preview). */
  bootTime?: () => number | null;
  /** Argon2id settings for new vaults; tests pass cheaper ones. */
  kdfParams?: KdfParams;
  now?: () => number;
};

const KEY_CHECK = 'rahasya';

/** Lets the "working…" state paint before the slow key derivation blocks the thread. */
const nextFrame = () => new Promise((resolve) => setTimeout(resolve, 0));

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

export function createSession({ device, biometrics, bootTime = () => null, kdfParams = { ...CRYPTO.argon2 }, now = Date.now }: Deps) {
  let saved: SavedVault | null = null;
  // A fingerprint attempt or change already running: a repeat tap, or the unlock screen's own prompt meeting a tap
  // on "Use fingerprint", joins it instead of opening a second prompt.
  let fingerprintUnlock: Promise<FingerprintResult> | null = null;
  let fingerprintChange: Promise<void> | null = null;

  return createStore<SessionState>()((set, get) => {
    function fingerprintState(v: SavedVault): FingerprintState {
      if (!v.fingerprint) return 'off';
      if (v.failedFingerprints >= FINGERPRINT.maxFailures) return 'too-many';
      if (now() - v.passwordTypedAt >= FINGERPRINT.passwordEveryMs) return 'expired';
      const boot = bootTime();
      if (boot !== null && (v.bootTime === null || Math.abs(boot - v.bootTime) > FINGERPRINT.bootToleranceMs)) return 'restarted';
      return 'ready';
    }

    /** Saves the record and mirrors what the screens show from it. */
    async function keep(next: SavedVault) {
      await device.save(next);
      saved = next;
      set({
        vaultId: next.vaultId,
        fingerprint: fingerprintState(next),
        hasRecoveryKey: !!next.recoveryWrappedVaultKey,
        lastBackup: next.lastBackup,
        backupSnoozedUntil: next.backupSnoozedUntil,
      });
    }

    const record = () => {
      if (!saved) throw new Error('There is no vault on this phone');
      return saved;
    };
    const openKey = () => {
      const { vaultKey } = get();
      if (!vaultKey) throw new Error('The vault is locked');
      return vaultKey;
    };
    const opensCheck = (key: Uint8Array, keyCheck: string) => {
      try {
        return openJson<string>(key, fromBase64(keyCheck)) === KEY_CHECK;
      } catch {
        return false;
      }
    };
    /** The master password was just typed: fingerprint unlock is good again for another 7 days. */
    const passwordTyped = (v: SavedVault): SavedVault => ({
      ...v,
      failedUnlocks: 0,
      waitUntil: 0,
      failedFingerprints: 0,
      passwordTypedAt: now(),
      bootTime: bootTime(),
    });

    function freshRecord(vaultKey: Uint8Array, keys: Omit<BackupKeys, 'keyCheck'>): SavedVault {
      const at = new Date(now()).toISOString();
      return passwordTyped({
        ...keys,
        keyCheck: toBase64(sealJson(vaultKey, KEY_CHECK)),
        createdAt: at,
        fingerprint: false,
        passwordTypedAt: 0,
        bootTime: null,
        failedUnlocks: 0,
        waitUntil: 0,
        failedFingerprints: 0,
      });
    }

    return {
      status: 'loading',
      fingerprint: 'off',
      hasRecoveryKey: false,

      async load() {
        await ready();
        const found = await device.read();
        if (!found) return set({ status: 'no-vault' });
        await keep(found);
        set({ status: 'locked' });
      },

      async setUp(password) {
        await nextFrame();
        const keys = createAccountKeys(password, kdfParams);
        wipe(keys.authKey);
        const at = new Date(now()).toISOString();
        await keep(
          freshRecord(keys.vaultKey, {
            vaultId: randomId(),
            kdfSalt: toBase64(keys.kdfSalt),
            kdfParams: keys.kdfParams,
            wrappedVaultKey: toBase64(keys.wrappedVaultKey),
            passwordChangedAt: at,
          }),
        );
        set({ status: 'unlocked', vaultKey: keys.vaultKey });
      },

      async unlock(password) {
        const v = record();
        if (now() < v.waitUntil) throw new UnlockFailed(0, v.waitUntil - now());
        await nextFrame();
        try {
          const { authKey, vaultKey } = unlockVault(password, {
            kdfSalt: fromBase64(v.kdfSalt),
            kdfParams: v.kdfParams,
            wrappedVaultKey: fromBase64(v.wrappedVaultKey),
          });
          wipe(authKey);
          await keep(passwordTyped(v));
          set({ status: 'unlocked', vaultKey });
          track(EVENT.VAULT_UNLOCKED, { method: 'master password' });
        } catch (e) {
          if (!(e instanceof WrongPasswordError)) throw e;
          // Past the free tries, each failure doubles the wait. Saved, so restarting the app doesn't reset it.
          const failedUnlocks = v.failedUnlocks + 1;
          track(EVENT.UNLOCK_FAILED, { method: 'master password', attempt: attemptNumber(failedUnlocks) });
          const over = failedUnlocks - LOCKOUT.maxTries;
          const wait = over >= 0 ? Math.min(LOCKOUT.waitMs * 2 ** over, LOCKOUT.maxWaitMs) : 0;
          await keep({ ...v, failedUnlocks, waitUntil: wait ? now() + wait : 0 });
          throw wait ? new UnlockFailed(0, wait) : new UnlockFailed(LOCKOUT.maxTries - failedUnlocks);
        }
      },

      unlockWithFingerprint() {
        fingerprintUnlock ??= (async (): Promise<FingerprintResult> => {
          if (fingerprintState(record()) !== 'ready') return 'password';
          const released = await biometrics.release();
          const v = record(); // read again: the prompt may have been open a while
          if (released instanceof Uint8Array && opensCheck(released, v.keyCheck)) {
            await keep({ ...v, failedFingerprints: 0 });
            set({ status: 'unlocked', vaultKey: released });
            track(EVENT.VAULT_UNLOCKED, { method: 'fingerprint' });
            return 'unlocked';
          }
          if (released === 'cancelled') return 'cancelled';
          if (released === 'failed') {
            track(EVENT.UNLOCK_FAILED, { method: 'fingerprint', attempt: attemptNumber(v.failedFingerprints + 1) });
            await keep({ ...v, failedFingerprints: v.failedFingerprints + 1 });
            return get().fingerprint === 'ready' ? 'failed' : 'password';
          }
          // The stored key is missing or wrong (app data cleared, or left from another vault): the master password is
          // needed, and fingerprint unlock has to be turned on again.
          if (released instanceof Uint8Array) wipe(released);
          await biometrics.forget().catch(() => undefined);
          await keep({ ...record(), fingerprint: false });
          return 'changed';
        })().finally(() => (fingerprintUnlock = null));
        return fingerprintUnlock;
      },

      lock() {
        const { vaultKey } = get();
        if (vaultKey) wipe(vaultKey);
        set({ status: saved ? 'locked' : 'no-vault', vaultKey: undefined });
      },

      fingerprintAvailable: () => biometrics.available(),

      setFingerprint(on) {
        fingerprintChange ??= (async () => {
          if (on) {
            await biometrics.store(openKey());
            await keep({ ...record(), fingerprint: true, failedFingerprints: 0 });
          } else {
            await biometrics.forget();
            await keep({ ...record(), fingerprint: false });
          }
        })().finally(() => (fingerprintChange = null));
        return fingerprintChange;
      },

      async changeMasterPassword(current, next) {
        const v = record();
        await nextFrame();
        let proof: ReturnType<typeof unlockVault>;
        try {
          proof = unlockVault(current, { kdfSalt: fromBase64(v.kdfSalt), kdfParams: v.kdfParams, wrappedVaultKey: fromBase64(v.wrappedVaultKey) });
        } catch (e) {
          if (e instanceof WrongPasswordError) throw new Error('Incorrect master password', { cause: e });
          throw e;
        }
        const changed = rewrapVaultKey(next, proof.vaultKey, kdfParams);
        wipe(proof.authKey, proof.vaultKey, changed.authKey);
        await keep(
          passwordTyped({
            ...v,
            kdfSalt: toBase64(changed.kdfSalt),
            kdfParams: changed.kdfParams,
            wrappedVaultKey: toBase64(changed.wrappedVaultKey),
            passwordChangedAt: new Date(now()).toISOString(),
          }),
        );
      },

      async makeRecoveryKey() {
        const { text, wrappedVaultKey } = createRecoveryKey(openKey());
        await keep({ ...record(), recoveryWrappedVaultKey: toBase64(wrappedVaultKey), recoveryChangedAt: new Date(now()).toISOString() });
        return text;
      },

      async confirm(password) {
        const v = record();
        if (password === undefined) return fingerprintState(v) === 'ready' && biometrics.confirm('Confirm it’s you');
        await nextFrame();
        try {
          const proof = unlockVault(password, { kdfSalt: fromBase64(v.kdfSalt), kdfParams: v.kdfParams, wrappedVaultKey: fromBase64(v.wrappedVaultKey) });
          wipe(proof.authKey, proof.vaultKey);
          await keep(passwordTyped(v));
          return true;
        } catch (e) {
          if (e instanceof WrongPasswordError) return false;
          throw e;
        }
      },

      savedVault: () => ({ ...record() }),

      async restore(keys, vaultKey, newPassword) {
        if (!opensCheck(vaultKey, keys.keyCheck)) throw new Error('This key doesn’t open this backup');
        let password: Omit<BackupKeys, 'keyCheck' | 'vaultId' | 'recoveryWrappedVaultKey' | 'recoveryChangedAt'> = keys;
        if (newPassword !== undefined) {
          await nextFrame();
          const changed = rewrapVaultKey(newPassword, vaultKey, kdfParams);
          wipe(changed.authKey);
          password = {
            kdfSalt: toBase64(changed.kdfSalt),
            kdfParams: changed.kdfParams,
            wrappedVaultKey: toBase64(changed.wrappedVaultKey),
            passwordChangedAt: new Date(now()).toISOString(),
          };
        }
        const fresh = freshRecord(vaultKey, {
          vaultId: keys.vaultId,
          kdfSalt: password.kdfSalt,
          kdfParams: password.kdfParams,
          wrappedVaultKey: password.wrappedVaultKey,
          passwordChangedAt: password.passwordChangedAt,
          recoveryWrappedVaultKey: keys.recoveryWrappedVaultKey,
          recoveryChangedAt: keys.recoveryChangedAt,
        });
        const previous = saved;
        const previousKey = get().vaultKey;
        await keep({ ...fresh, keyCheck: keys.keyCheck });
        set({ status: 'unlocked', vaultKey });
        // The fingerprint key opens the vault that was here before, so it goes; so does that vault's key.
        if (previous?.fingerprint) await biometrics.forget().catch(() => undefined);
        if (previousKey && previousKey !== vaultKey) wipe(previousKey);
      },

      async adoptPassword(keys, password) {
        await nextFrame();
        let opened: ReturnType<typeof unlockVault>;
        try {
          opened = unlockVault(password, { kdfSalt: fromBase64(keys.kdfSalt), kdfParams: keys.kdfParams, wrappedVaultKey: fromBase64(keys.wrappedVaultKey) });
        } catch (e) {
          if (e instanceof WrongPasswordError) throw new Error('Incorrect master password', { cause: e });
          throw e;
        }
        const same = sameBytes(opened.vaultKey, openKey());
        wipe(opened.authKey, opened.vaultKey);
        if (!same) throw new Error('This backup belongs to a different vault');
        const { kdfSalt, kdfParams: params, wrappedVaultKey, passwordChangedAt } = keys;
        await keep(passwordTyped({ ...record(), kdfSalt, kdfParams: params, wrappedVaultKey, passwordChangedAt }));
      },

      async adoptRecoveryKey(keys) {
        const v = record();
        if (!keys.recoveryWrappedVaultKey || !keys.recoveryChangedAt) return;
        if (v.recoveryChangedAt && v.recoveryChangedAt >= keys.recoveryChangedAt) return;
        await keep({ ...v, recoveryWrappedVaultKey: keys.recoveryWrappedVaultKey, recoveryChangedAt: keys.recoveryChangedAt });
      },

      async noteBackup(entries) {
        await keep({ ...record(), lastBackup: { at: new Date(now()).toISOString(), entries }, backupSnoozedUntil: undefined });
      },

      async snoozeBackupReminder() {
        await keep({ ...record(), backupSnoozedUntil: now() + BACKUP.snoozeMs });
      },
    };
  });
}

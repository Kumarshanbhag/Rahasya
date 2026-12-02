import { CRYPTO } from '@rahasya/config';
import { ready } from '@rahasya/crypto';
import type { Biometrics, SavedVault } from '@/features/session/device-store.types';
import { createSession } from '@/features/session/session';
import { blankEntry, type EntryData } from '@/features/vault/entry';
import type { StoredVault, VaultDisk } from '@/features/vault/vault-disk';
import { createVault } from '@/features/vault/vault-store';
import { checkBackup, mergeVaults, openBackup, unlockBackup, writeBackup } from '../backup';

const FAST = { memoryKiB: CRYPTO.argon2Min.memoryKiB, iterations: 1, parallelism: 1 };
const PASSWORD = 'orbit candle mango thunder';
const passwordOf = (data: EntryData) => data.fields.find((f) => f.label === 'Password')!;
const noFingerprint: Biometrics = {
  available: async () => false,
  store: async () => {},
  release: async () => 'failed',
  confirm: async () => false,
  forget: async () => {},
};

/** One phone: its vault record, its storage, a session and a vault, all real; only the storage is in memory. */
function phone(clock: () => number) {
  let record: SavedVault | null = null;
  const files = new Map<string, StoredVault>();
  const disk: VaultDisk = {
    read: async (id) => structuredClone(files.get(id) ?? null),
    write: async (id, v) => void files.set(id, structuredClone(v)),
    remove: async (id) => void files.delete(id),
  };
  const session = createSession({
    device: { read: async () => record, save: async (v) => void (record = v), forget: async () => void (record = null) },
    biometrics: noFingerprint,
    kdfParams: FAST,
    now: clock,
  });
  const vault = createVault({ disk, session, now: () => new Date(clock()) });
  return { session, vault, disk };
}

async function backUp(p: ReturnType<typeof phone>, at: Date) {
  const saved = p.session.getState().savedVault();
  const stored = (await p.disk.read(saved.vaultId))!;
  return writeBackup({ saved, vault: stored, vaultKey: p.session.getState().vaultKey!, settings: {}, device: 'test', at });
}

beforeAll(() => ready());

it('moves a vault to a new phone with one backup file, then keeps both phones in step', async () => {
  let time = Date.parse('2026-12-01T10:00:00Z');
  const clock = () => time;
  const tick = () => (time += 60_000);

  // Phone A: set up, add an entry, back up.
  const a = phone(clock);
  await a.session.getState().setUp(PASSWORD);
  await a.vault.getState().sync();
  const netflix = blankEntry('login');
  netflix.name = 'Netflix';
  netflix.fields[1]!.value = 'first password';
  const { id } = await a.vault.getState().save({ data: netflix });
  tick();
  const file = await backUp(a, new Date(time));

  // Phone B: restore from that file with the master password.
  const b = phone(clock);
  await b.session.getState().load();
  const backup = checkBackup(file);
  const key = unlockBackup(backup, PASSWORD);
  await b.disk.write(backup.header.vaultId, openBackup(backup, key).vault);
  await b.session.getState().restore(backup.header, key);
  await b.vault.getState().sync();
  expect(passwordOf(b.vault.getState().entries[id]!.data).value).toBe('first password');

  // B changes the password and adds an entry; A, later, deletes nothing but adds its own.
  tick();
  const changed = structuredClone(b.vault.getState().entries[id]!.data);
  passwordOf(changed).value = 'second password';
  await b.vault.getState().save({ id, data: changed });
  const gmail = blankEntry('login');
  gmail.name = 'Gmail';
  const { id: gmailId } = await b.vault.getState().save({ data: gmail });
  tick();
  const fromB = checkBackup(await backUp(b, new Date(time)));

  // A updates from B's backup: it gets B's newer password, keeps the old one in history, and gains Gmail.
  const keyA = a.session.getState().vaultKey!;
  const merged = mergeVaults((await a.disk.read(a.session.getState().vaultId!))!, openBackup(fromB, keyA).vault, keyA, new Date(time));
  await a.disk.write(a.session.getState().vaultId!, merged.vault);
  await a.vault.getState().sync();
  expect(merged).toMatchObject({ added: 1, updated: 1, removed: 0 });
  const onA = a.vault.getState().entries[id]!.data;
  expect(passwordOf(onA).value).toBe('second password');
  expect(onA.passwordHistory.map((p) => p.value)).toContain('first password');
  expect(a.vault.getState().entries[gmailId]!.data.name).toBe('Gmail');
});

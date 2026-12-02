import { fromBase64, openJson, ready, sealJson, toBase64 } from '@rahasya/crypto';
import { blankEntry, type EntryData } from '../entry';
import type { StoredItem, StoredVault, VaultDisk } from '../vault-disk';
import { createVault } from '../vault-store';

let vaultKey: Uint8Array;
beforeAll(async () => {
  await ready();
  vaultKey = new Uint8Array(32).fill(7);
});

const NOW = new Date('2026-12-01T10:00:00.000Z');

function login(name: string, password = 'Qv7#mR2!tL9x'): EntryData {
  const e = blankEntry('login');
  e.name = name;
  e.fields[0]!.value = 'priya@example.com';
  e.fields[1]!.value = password;
  return e;
}

const enc = (value: unknown, key = vaultKey) => toBase64(sealJson(key, value));
const storedItem = (data: EntryData, extra: Partial<StoredItem> = {}): StoredItem => ({
  blob: enc(data),
  groupId: null,
  labelIds: [],
  revision: 1,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-01T10:00:00.000Z',
  deletedAt: null,
  ...extra,
});

/** A phone's storage in memory: what was written is exactly what the next read returns. */
function setup(start: Partial<StoredVault> = {}) {
  let onDisk: StoredVault | null = { revision: 1, items: {}, groups: {}, labels: {}, ...start };
  const disk: VaultDisk = {
    read: jest.fn(async () => onDisk && structuredClone(onDisk)),
    write: jest.fn(async (_owner, vault) => void (onDisk = structuredClone(vault))),
  };
  const session = { getState: () => ({ vaultKey, email: 'priya@example.com' }) };
  const vault = createVault({ disk, session, now: () => NOW });
  return { disk, vault, onDisk: () => onDisk! };
}

it('reads the vault from the phone and decrypts it', async () => {
  const { vault } = setup({ items: { e1: storedItem(login('Netflix')) } });
  await vault.getState().sync();
  expect(vault.getState().entries.e1?.data.name).toBe('Netflix');
});

it('starts empty on a phone with no vault yet', async () => {
  const { vault, disk } = setup();
  (disk.read as jest.Mock).mockResolvedValueOnce(null);
  await vault.getState().sync();
  expect(vault.getState().entries).toEqual({});
});

it('keeps each account in its own place on the phone', async () => {
  const { vault, disk } = setup();
  await vault.getState().sync();
  await vault.getState().save({ data: login('Netflix') });
  expect(disk.read).toHaveBeenCalledWith('priya@example.com');
  expect(disk.write).toHaveBeenCalledWith('priya@example.com', expect.anything());
});

it('skips an entry it cannot decrypt instead of failing the whole vault, and leaves it on the phone', async () => {
  const { vault, onDisk } = setup({
    items: { bad: storedItem(login('x'), { blob: enc(login('x'), new Uint8Array(32).fill(9)) }), ok: storedItem(login('Gmail')) },
  });
  await vault.getState().sync();
  expect(Object.keys(vault.getState().entries)).toEqual(['ok']);
  expect(vault.getState().unreadable).toBe(1);
  expect(onDisk().items.bad).toBeDefined();
});

it('encrypts a new entry before it is written; the phone never stores the password', async () => {
  const { vault, onDisk } = setup();
  await vault.getState().sync();
  const { id } = await vault.getState().save({ data: login('  Netflix ') });
  expect(JSON.stringify(onDisk())).not.toContain('Qv7#mR2!tL9x');
  expect(JSON.stringify(onDisk())).not.toContain('Netflix');
  expect(openJson<EntryData>(vaultKey, fromBase64(onDisk().items[id]!.blob)).name).toBe('Netflix');
  expect(vault.getState().entries[id]).toMatchObject({ data: { name: 'Netflix' }, createdAt: NOW.toISOString() });
});

it('a saved entry is still there after the app restarts', async () => {
  const first = setup();
  await first.vault.getState().sync();
  const { id } = await first.vault.getState().save({ data: login('Netflix') });
  const again = createVault({ disk: first.disk, session: { getState: () => ({ vaultKey, email: 'priya@example.com' }) } });
  await again.getState().sync();
  expect(again.getState().entries[id]?.data.name).toBe('Netflix');
});

it('saving an edit keeps the old password in history and moves the change counter on', async () => {
  const { vault, onDisk } = setup({ revision: 4, items: { e1: storedItem(login('Netflix', 'old password')) } });
  await vault.getState().sync();
  const edited = structuredClone(vault.getState().entries.e1!.data);
  edited.fields[1]!.value = 'new password';
  expect(await vault.getState().save({ id: 'e1', data: edited })).toEqual({ id: 'e1', conflict: false });
  expect(vault.getState().entries.e1!.data.passwordHistory[0]?.value).toBe('old password');
  expect(onDisk()).toMatchObject({ revision: 5, items: { e1: { revision: 5, createdAt: '2026-10-01T10:00:00.000Z' } } });
});

it('two quick saves both land; neither overwrites the other', async () => {
  const { vault, onDisk } = setup();
  await vault.getState().sync();
  const [a, b] = await Promise.all([vault.getState().save({ data: login('Netflix') }), vault.getState().save({ data: login('Gmail') })]);
  expect(Object.keys(onDisk().items).sort()).toEqual([a.id, b.id].sort());
});

it('changes nothing in memory when the phone refuses the write', async () => {
  const { vault, disk } = setup();
  await vault.getState().sync();
  (disk.write as jest.Mock).mockRejectedValueOnce(new Error('Storage full'));
  await expect(vault.getState().save({ data: login('Netflix') })).rejects.toThrow('Storage full');
  expect(vault.getState().entries).toEqual({});
  await vault.getState().save({ data: login('Gmail') });
  expect(Object.values(vault.getState().entries).map((e) => e.data.name)).toEqual(['Gmail']);
});

it('moves entries to Trash, restores them and deletes them forever', async () => {
  const { vault, onDisk } = setup({ items: { e1: storedItem(login('Netflix')) } });
  await vault.getState().sync();
  await vault.getState().trash('e1');
  expect(vault.getState().entries.e1?.deletedAt).toBe(NOW.toISOString());
  expect(onDisk().items.e1?.deletedAt).toBe(NOW.toISOString());
  await vault.getState().restore('e1');
  expect(vault.getState().entries.e1?.deletedAt).toBeNull();
  await vault.getState().trash('e1');
  await vault.getState().purge('e1');
  expect(vault.getState().entries.e1).toBeUndefined();
  expect(onDisk().items.e1).toBeUndefined();
});

it('deletes entries that have been in Trash for more than 30 days when the vault opens', async () => {
  const { vault, onDisk } = setup({
    items: {
      old: storedItem(login('Old'), { deletedAt: '2026-10-01T09:00:00.000Z' }),
      recent: storedItem(login('Recent'), { deletedAt: '2026-11-20T09:00:00.000Z' }),
    },
  });
  await vault.getState().sync();
  expect(Object.keys(vault.getState().entries)).toEqual(['recent']);
  expect(Object.keys(onDisk().items)).toEqual(['recent']);
});

it('forgets every decrypted entry when the vault locks', async () => {
  const { vault } = setup({ items: { e1: storedItem(login('Netflix')) } });
  await vault.getState().sync();
  vault.getState().clear();
  expect(vault.getState()).toMatchObject({ entries: {}, revision: 0 });
});

describe('groups and labels', () => {
  const opened = (nameEnc: string) => openJson<string>(vaultKey, fromBase64(nameEnc));
  const group = (name: string, parentId: string | null = null) => ({ parentId, nameEnc: enc(name), sortOrder: 0, createdAt: '2026-10-01T10:00:00.000Z' });
  const label = (name: string) => ({ nameEnc: enc(name), createdAt: '2026-10-01T10:00:00.000Z' });

  it('decrypts group and label names from the phone', async () => {
    const { vault } = setup({ groups: { g1: group('Work'), g2: group('Banking', 'g1') }, labels: { l1: label('Personal') } });
    await vault.getState().sync();
    expect(vault.getState().groups.g2).toMatchObject({ name: 'Banking', parentId: 'g1' });
    expect(vault.getState().labels.l1?.name).toBe('Personal');
  });

  it('encrypts a new group name, and renames it', async () => {
    const { vault, onDisk } = setup();
    await vault.getState().sync();
    const id = await vault.getState().addGroup('Work', null);
    expect(opened(onDisk().groups[id]!.nameEnc)).toBe('Work');
    expect(JSON.stringify(onDisk())).not.toContain('Work');
    await vault.getState().renameGroup(id, 'Office');
    expect(opened(onDisk().groups[id]!.nameEnc)).toBe('Office');
    expect(vault.getState().groups[id]?.name).toBe('Office');
  });

  it('deletes a group with its subgroups; their entries stay, in no group', async () => {
    const { vault, onDisk } = setup({
      items: { e1: storedItem(login('HDFC'), { groupId: 'g2' }) },
      groups: { g1: group('Work'), g2: group('Banking', 'g1'), g3: group('Home') },
    });
    await vault.getState().sync();
    await vault.getState().deleteGroup('g1');
    expect(Object.keys(onDisk().groups)).toEqual(['g3']);
    expect(onDisk().items.e1?.groupId).toBeNull();
    expect(Object.keys(vault.getState().groups)).toEqual(['g3']);
    expect(vault.getState().entries.e1?.groupId).toBeNull();
  });

  it('adds, renames and deletes labels; a deleted label comes off its entries', async () => {
    const { vault, onDisk } = setup({ items: { e1: storedItem(login('Netflix'), { labelIds: ['l1'] }) }, labels: { l1: label('Personal') } });
    await vault.getState().sync();
    const id = await vault.getState().addLabel('Shopping');
    expect(opened(onDisk().labels[id]!.nameEnc)).toBe('Shopping');
    await vault.getState().renameLabel(id, 'Shops');
    expect(vault.getState().labels[id]?.name).toBe('Shops');
    await vault.getState().deleteLabel('l1');
    expect(onDisk().labels.l1).toBeUndefined();
    expect(onDisk().items.e1?.labelIds).toEqual([]);
    expect(vault.getState().entries.e1?.labelIds).toEqual([]);
  });

  it('forgets groups and labels when the vault locks', async () => {
    const { vault } = setup({ groups: { g1: group('Work') }, labels: { l1: label('Personal') } });
    await vault.getState().sync();
    vault.getState().clear();
    expect(vault.getState()).toMatchObject({ groups: {}, labels: {} });
  });
});

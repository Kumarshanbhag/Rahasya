import { blankEntry } from '@/features/vault/entry';
import type { Entry } from '@/features/vault/vault-store';
import { vaultHealth } from '../health';

const now = new Date('2026-10-12T00:00:00Z');
const STRONG = 'Kx9#vT2!mQ7$wR4&zP';

function login(
  id: string,
  password: string,
  { createdAt = '2026-09-01T00:00:00Z', changedAt, deletedAt = null }: { createdAt?: string; changedAt?: string; deletedAt?: string | null } = {},
): Entry {
  const data = blankEntry('login');
  data.name = `Site ${id}`;
  data.fields[1]!.value = password;
  if (changedAt) data.passwordHistory = [{ fieldId: data.fields[1]!.id, label: 'Password', value: 'older', changedAt }];
  return { id, data, groupId: null, labelIds: [], revision: 1, createdAt, updatedAt: createdAt, deletedAt };
}
const vault = (...list: Entry[]) => Object.fromEntries(list.map((e) => [e.id, e]));

it('has no score until there is a password to check', () => {
  expect(vaultHealth({}, now)).toMatchObject({ score: null, total: 0 });
  const note = { ...login('n', ''), data: { ...blankEntry('note'), name: 'Note' } };
  expect(vaultHealth(vault(note), now).total).toBe(0);
});

it('scores 100 when every password is strong, unique and recent', () => {
  expect(vaultHealth(vault(login('a', STRONG), login('b', `${STRONG}2`)), now)).toMatchObject({ score: 100, total: 2, counts: { weak: 0, reused: 0, old: 0 } });
});

it('finds weak, reused and old passwords; the score is the share with no problems', () => {
  const health = vaultHealth(
    vault(
      login('weak', 'password1'),
      login('r1', STRONG),
      login('r2', STRONG),
      login('old', `${STRONG}old`, { createdAt: '2025-01-01T00:00:00Z' }),
      login('fine', `${STRONG}fine`),
    ),
    now,
  );
  expect(health.counts).toEqual({ weak: 1, reused: 2, old: 1 });
  expect(health.score).toBe(20);
});

it('dates a password from its last change, not from when the entry was made', () => {
  const changed = login('a', STRONG, { createdAt: '2024-01-01T00:00:00Z', changedAt: '2026-06-01T00:00:00Z' });
  expect(vaultHealth(vault(changed), now).counts.old).toBe(0);
});

it('leaves out entries in Trash', () => {
  expect(vaultHealth(vault(login('a', 'password1', { deletedAt: '2026-10-01T00:00:00Z' })), now).total).toBe(0);
});

it('lists what to fix first: weak, then reused, then old, most problems first', () => {
  const health = vaultHealth(
    vault(
      login('old', `${STRONG}old`, { createdAt: '2025-01-01T00:00:00Z' }),
      login('r1', STRONG),
      login('r2', STRONG),
      login('weakold', 'password1', { createdAt: '2025-01-01T00:00:00Z' }),
      login('fine', `${STRONG}fine`),
    ),
    now,
  );
  expect(health.fixFirst.map((f) => [f.entry.id, f.issues])).toEqual([
    ['weakold', ['weak', 'old']],
    ['r1', ['reused']],
    ['r2', ['reused']],
    ['old', ['old']],
  ]);
});

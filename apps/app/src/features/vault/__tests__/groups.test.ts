import { blankEntry } from '../entry';
import { groupDepth, groupPath, groupTree, withSubgroups } from '../groups';
import type { Entry, Group } from '../vault-store';

const group = (id: string, name: string, parentId: string | null = null, createdAt = '2026-10-01T00:00:00Z'): Group => ({
  id,
  parentId,
  name,
  sortOrder: 0,
  createdAt,
});

const groups: Record<string, Group> = {
  work: group('work', 'Work', null, '2026-10-01T00:00:00Z'),
  banking: group('banking', 'Banking', 'work', '2026-10-02T00:00:00Z'),
  hdfc: group('hdfc', 'HDFC', 'banking', '2026-10-03T00:00:00Z'),
  home: group('home', 'Home', null, '2026-10-04T00:00:00Z'),
};

function entry(id: string, groupId: string | null, deletedAt: string | null = null): Entry {
  return { id, data: blankEntry('login'), groupId, labelIds: [], revision: 1, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', deletedAt };
}

it('nests groups under their parents, in the order the vault list is sorted', () => {
  const tree = groupTree(groups, {}, 'name-asc');
  expect(tree.map((g) => g.name)).toEqual(['Home', 'Work']);
  expect(tree[1]!.children[0]!.name).toBe('Banking');
  expect(tree[1]!.children[0]!.children[0]!.name).toBe('HDFC');
  expect(groupTree(groups, {}, 'name-desc').map((g) => g.name)).toEqual(['Work', 'Home']);
  expect(groupTree(groups, {}, 'newest').map((g) => g.name)).toEqual(['Home', 'Work']);
  expect(groupTree(groups, {}, 'oldest').map((g) => g.name)).toEqual(['Work', 'Home']);
});

it('counts the entries in a group and its subgroups, leaving out Trash', () => {
  const entries = {
    a: entry('a', 'work'),
    b: entry('b', 'banking'),
    c: entry('c', 'hdfc'),
    d: entry('d', 'hdfc', '2026-10-05T00:00:00Z'),
    e: entry('e', null),
  };
  const [home, work] = groupTree(groups, entries, 'name-asc');
  expect(home!.count).toBe(0);
  expect(work!.count).toBe(3);
  expect(work!.children[0]!.count).toBe(2);
  expect(work!.children[0]!.children[0]!.count).toBe(1);
});

it('knows how deep a group sits and the path to it', () => {
  expect(groupDepth(groups, 'work')).toBe(1);
  expect(groupDepth(groups, 'hdfc')).toBe(3);
  expect(groupPath(groups, 'hdfc')).toEqual(['Work', 'Banking', 'HDFC']);
  expect(groupPath(groups, 'missing')).toEqual([]);
});

it('finds a group with everything inside it', () => {
  expect([...withSubgroups(groups, 'work')].sort()).toEqual(['banking', 'hdfc', 'work']);
  expect([...withSubgroups(groups, 'home')]).toEqual(['home']);
});

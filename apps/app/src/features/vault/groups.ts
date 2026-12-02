import type { SortOrder } from './vault-list';
import type { Entry, Group } from './vault-store';

/** A group as the drawer shows it: its subgroups inside it, and how many entries it holds including theirs. */
export type GroupNode = { id: string; name: string; depth: number; count: number; children: GroupNode[] };

const byName = (a: Group, b: Group) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
const compare: Record<SortOrder, (a: Group, b: Group) => number> = {
  'name-asc': byName,
  'name-desc': (a, b) => byName(b, a),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
};

/** Every group nested under its parent, each level in the order the vault list is sorted, with entry counts. */
export function groupTree(groups: Record<string, Group>, entries: Record<string, Entry>, sort: SortOrder): GroupNode[] {
  const direct = new Map<string, number>();
  for (const e of Object.values(entries)) if (e.groupId && !e.deletedAt) direct.set(e.groupId, (direct.get(e.groupId) ?? 0) + 1);

  const level = (parentId: string | null, depth: number): GroupNode[] =>
    Object.values(groups)
      .filter((g) => g.parentId === parentId)
      .sort(compare[sort])
      .map((g) => {
        const children = level(g.id, depth + 1);
        const count = (direct.get(g.id) ?? 0) + children.reduce((sum, c) => sum + c.count, 0);
        return { id: g.id, name: g.name, depth, count, children };
      });
  return level(null, 1);
}

/** The names from the top-level group down to this one, such as Work › Banking › HDFC. */
export function groupPath(groups: Record<string, Group>, id: string | null): string[] {
  const path: string[] = [];
  for (let at = id ? groups[id] : undefined; at; at = at.parentId ? groups[at.parentId] : undefined) path.unshift(at.name);
  return path;
}

/** 1 for a top-level group, up to 3 for the deepest. */
export const groupDepth = (groups: Record<string, Group>, id: string) => groupPath(groups, id).length;

/** A group's id with the ids of every group inside it, at any depth. */
export function withSubgroups(groups: Record<string, Group>, id: string): Set<string> {
  const found = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const g of Object.values(groups)) {
      if (g.parentId && found.has(g.parentId) && !found.has(g.id)) {
        found.add(g.id);
        grew = true;
      }
    }
  }
  return found;
}

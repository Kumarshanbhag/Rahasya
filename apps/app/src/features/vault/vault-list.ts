import { TRASH_RETENTION_MS } from '@rahasya/config';
import { isHidden } from './entry';
import type { Entry } from './vault-store';

export type SortOrder = 'name-asc' | 'name-desc' | 'newest' | 'oldest';

export const SORT_LABELS: Record<SortOrder, string> = {
  'name-asc': 'Name A to Z',
  'name-desc': 'Name Z to A',
  newest: 'Newest first',
  oldest: 'Oldest first',
};

const byName = (a: Entry, b: Entry) => a.data.name.localeCompare(b.data.name, undefined, { sensitivity: 'base' });
const compare: Record<SortOrder, (a: Entry, b: Entry) => number> = {
  'name-asc': byName,
  'name-desc': (a, b) => byName(b, a),
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
};

/** What searching can see: the name, field labels and visible values. Hidden values never match. */
function searchable(entry: Entry) {
  const visible = entry.data.fields.flatMap((f) => (isHidden(f.kind) ? [f.label] : [f.label, f.value]));
  return [entry.data.name, ...visible].join('\n').toLowerCase();
}

type ListFilter = {
  search: string;
  sort: SortOrder;
  /** A chosen group with its subgroups; entries elsewhere are left out. */
  within?: Set<string>;
  /** Chosen labels; an entry with any of them is shown. */
  labelIds?: string[];
};

/** The entries the home list shows: not in Trash, in the chosen group, with a chosen label, matching the search, in order. */
export function visibleEntries(entries: Record<string, Entry>, { search, sort, within, labelIds = [] }: ListFilter) {
  const query = search.trim().toLowerCase();
  return Object.values(entries)
    .filter(
      (e) =>
        !e.deletedAt &&
        (!within || (e.groupId !== null && within.has(e.groupId))) &&
        (!labelIds.length || e.labelIds.some((l) => labelIds.includes(l))) &&
        (!query || searchable(e).includes(query)),
    )
    .sort(compare[sort]);
}

/** Entries in Trash, the most recently deleted first. */
export function trashedEntries(entries: Record<string, Entry>) {
  return Object.values(entries)
    .filter((e) => e.deletedAt)
    .sort((a, b) => b.deletedAt!.localeCompare(a.deletedAt!));
}

/** Whole days until an entry in Trash is deleted forever (the server does it after 30 days), rounded up. */
export function daysLeft(deletedAt: string, now: Date) {
  const remaining = new Date(deletedAt).getTime() + TRASH_RETENTION_MS - now.getTime();
  return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
}

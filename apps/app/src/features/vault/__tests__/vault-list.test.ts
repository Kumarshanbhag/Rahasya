import { blankEntry } from '../entry';
import { daysLeft, trashedEntries, visibleEntries } from '../vault-list';
import type { Entry } from '../vault-store';

function entry(id: string, name: string, createdAt: string, username = '', password = '', deletedAt: string | null = null): Entry {
  const data = blankEntry('login');
  data.name = name;
  data.fields[0]!.value = username;
  data.fields[1]!.value = password;
  return { id, data, groupId: null, labelIds: [], revision: 1, createdAt, updatedAt: createdAt, deletedAt };
}

const entries = Object.fromEntries(
  [
    entry('a', 'netflix', '2026-10-03T00:00:00Z', 'priya@example.com', 'hunter2'),
    entry('b', 'Amazon', '2026-10-01T00:00:00Z', 'priya.shop'),
    entry('c', 'Gmail', '2026-10-02T00:00:00Z', 'priya@gmail.com'),
    entry('d', 'Old bank', '2026-09-01T00:00:00Z', '', '', '2026-10-05T00:00:00Z'),
  ].map((e) => [e.id, e]),
);
const names = (list: Entry[]) => list.map((e) => e.data.name);

it('lists entries A to Z by default, ignoring case and leaving out Trash', () => {
  expect(names(visibleEntries(entries, { search: '', sort: 'name-asc' }))).toEqual(['Amazon', 'Gmail', 'netflix']);
});

it('sorts Z to A, newest first and oldest first', () => {
  expect(names(visibleEntries(entries, { search: '', sort: 'name-desc' }))).toEqual(['netflix', 'Gmail', 'Amazon']);
  expect(names(visibleEntries(entries, { search: '', sort: 'newest' }))).toEqual(['netflix', 'Gmail', 'Amazon']);
  expect(names(visibleEntries(entries, { search: '', sort: 'oldest' }))).toEqual(['Amazon', 'Gmail', 'netflix']);
});

it('searches names, usernames and field labels', () => {
  expect(names(visibleEntries(entries, { search: 'GMAIL', sort: 'name-asc' }))).toEqual(['Gmail']);
  expect(names(visibleEntries(entries, { search: 'shop', sort: 'name-asc' }))).toEqual(['Amazon']);
});

it('never matches on a hidden value, so typing a password finds nothing', () => {
  expect(visibleEntries(entries, { search: 'hunter2', sort: 'name-asc' })).toEqual([]);
});

it('shows only the entries in a group and its subgroups when one is chosen', () => {
  const placed = { ...entries, a: { ...entries.a!, groupId: 'work' }, c: { ...entries.c!, groupId: 'banking' } };
  expect(names(visibleEntries(placed, { search: '', sort: 'name-asc', within: new Set(['work', 'banking']) }))).toEqual(['Gmail', 'netflix']);
  expect(names(visibleEntries(placed, { search: '', sort: 'name-asc', within: new Set(['banking']) }))).toEqual(['Gmail']);
});

it('shows entries with any of the chosen labels', () => {
  const labelled = { ...entries, a: { ...entries.a!, labelIds: ['personal'] }, b: { ...entries.b!, labelIds: ['shopping', 'personal'] } };
  expect(names(visibleEntries(labelled, { search: '', sort: 'name-asc', labelIds: ['shopping'] }))).toEqual(['Amazon']);
  expect(names(visibleEntries(labelled, { search: '', sort: 'name-asc', labelIds: ['shopping', 'personal'] }))).toEqual(['Amazon', 'netflix']);
  expect(names(visibleEntries(labelled, { search: '', sort: 'name-asc', labelIds: [] }))).toEqual(['Amazon', 'Gmail', 'netflix']);
});

describe('Trash', () => {
  const now = new Date('2026-10-07T12:00:00Z');

  it('lists only entries in Trash, the most recently deleted first', () => {
    const more = { ...entries, e: entry('e', 'Older delete', '2026-08-01T00:00:00Z', '', '', '2026-09-20T00:00:00Z') };
    expect(names(trashedEntries(more))).toEqual(['Old bank', 'Older delete']);
  });

  it('counts the days left of the 30, rounding up, and never below zero', () => {
    expect(daysLeft('2026-10-07T12:00:00Z', now)).toBe(30);
    expect(daysLeft('2026-10-05T00:00:00Z', now)).toBe(28);
    expect(daysLeft('2026-09-08T00:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-08-01T00:00:00Z', now)).toBe(0);
  });
});

import type { FieldChange } from '@rahasya/motion';
import { type EntryData, type Field, type FieldKind, isHidden, type Template } from './entry';

/** A field while an entry is being edited: possibly just added, possibly marked for removal (undoable until saved). */
export type DraftField = Field & { isNew?: boolean; removing?: boolean };
export type Draft = { name: string; notes: string; fields: DraftField[] };

/** The kinds of field that can be added, visible ones first, and whether each is hidden (masked, copy without showing). */
export const FIELD_TYPES: { label: string; kind: FieldKind; hidden: boolean }[] = (
  [
    ['Text', 'text'],
    ['Number', 'number'],
    ['Note', 'note'],
    ['Date', 'date'],
    ['Email', 'email'],
    ['Phone', 'phone'],
    ['Link', 'link'],
    ['Secret', 'secret'],
    ['PIN', 'pin'],
    ['2FA code', 'totp'],
  ] as const
).map(([label, kind]) => ({ label, kind, hidden: isHidden(kind) }));

const SUGGESTIONS: Record<Template, [string, FieldKind][]> = {
  login: [
    ['Recovery codes', 'secret'],
    ['Security question', 'secret'],
    ['Backup email', 'email'],
  ],
  bank: [
    ['Transaction PIN', 'pin'],
    ['Customer ID', 'text'],
    ['Security answer', 'secret'],
    ['Recovery code', 'secret'],
    ['IFSC code', 'text'],
    ['UPI PIN', 'pin'],
  ],
  card: [
    ['Billing address', 'text'],
    ['Bank helpline', 'text'],
    ['Credit limit', 'text'],
  ],
  wifi: [
    ['Router admin password', 'secret'],
    ['Network name (SSID)', 'text'],
  ],
  // A note's likely extras (a date, a link) are already among the kinds of field, so it suggests nothing more.
  note: [],
};

/**
 * Extra fields people often add to this kind of entry, leaving out any it already has. Every field, required by the
 * spec or not, can be removed and any kind added: the owner chose that over locking a login's username and password.
 */
export function suggestionsFor(template: Template, existing: string[]): { label: string; kind: FieldKind }[] {
  const have = new Set(existing.map((l) => l.toLowerCase()));
  return SUGGESTIONS[template].filter(([label]) => !have.has(label.toLowerCase())).map(([label, kind]) => ({ label, kind }));
}

const fieldId = () => Math.random().toString(36).slice(2, 10);

export const newField = (label: string, kind: FieldKind): DraftField => ({ id: fieldId(), label, kind, value: '', isNew: true });

export const startDraft = (entry: EntryData): DraftField[] => entry.fields.map((f) => ({ ...f }));

/** How a field shows while editing: unchanged, edited (changing it back clears this), new, or about to be removed. */
export function rowState(field: DraftField, original: EntryData): 'same' | 'edited' | 'new' | 'removing' {
  if (field.isNew) return 'new';
  if (field.removing) return 'removing';
  return original.fields.find((f) => f.id === field.id)?.value === field.value ? 'same' : 'edited';
}

/** Every field with what happened to it, in order: the name, the fields, the notes. New fields left empty don't count. */
export function draftChanges(original: EntryData, draft: Draft): FieldChange[] {
  const changes: FieldChange[] = [{ label: 'Name', change: draft.name.trim() === original.name ? 'same' : 'edited' }];
  for (const field of draft.fields) {
    if (field.isNew) {
      if (field.value.trim()) changes.push({ label: field.label, change: 'new' });
      continue;
    }
    const state = rowState(field, original);
    changes.push({ label: field.label, change: state === 'removing' ? 'removed' : state === 'new' ? 'new' : state });
  }
  if (draft.notes !== original.notes) changes.push({ label: 'Notes', change: 'edited' });
  return changes;
}

/** The toast after saving, such as "1 updated, 1 added, 1 removed". */
export function changeSummary(changes: FieldChange[]) {
  const count = (kind: FieldChange['change']) => changes.filter((c) => c.change === kind).length;
  return [
    [count('edited'), 'updated'],
    [count('new'), 'added'],
    [count('removed'), 'removed'],
  ]
    .filter(([n]) => n)
    .map(([n, word]) => `${n} ${word}`)
    .join(', ');
}

/** The entry as it will be saved: fields in their order, removed ones and empty new ones left out. */
export function applyDraft(original: EntryData, draft: Draft): EntryData {
  return {
    ...original,
    name: draft.name.trim(),
    notes: draft.notes,
    fields: draft.fields.filter((f) => !f.removing && !(f.isNew && !f.value.trim())).map(({ isNew: _new, removing: _removing, ...field }) => field),
  };
}

/**
 * Where a dragged row lands: it passes a neighbour once it has moved more than half that neighbour's height.
 * `heights` are the rows' heights including the gap below each.
 */
export function dropIndex(heights: number[], from: number, dy: number) {
  let to = from;
  let left = dy;
  while (left > 0 && to < heights.length - 1 && left > heights[to + 1]! / 2) left -= heights[++to]!;
  while (left < 0 && to > 0 && -left > heights[to - 1]! / 2) left += heights[--to]!;
  return to;
}

export function moveField<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** Whether the fields the entry already had now sit in a different order. Added and removed fields don't count. */
export function isReordered(original: EntryData, fields: DraftField[]) {
  const kept = fields.filter((f) => !f.isNew).map((f) => f.id);
  return original.fields.some((f, i) => f.id !== kept[i]);
}

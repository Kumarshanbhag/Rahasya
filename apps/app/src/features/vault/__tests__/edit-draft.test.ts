import {
  applyDraft,
  changeSummary,
  draftChanges,
  dropIndex,
  FIELD_TYPES,
  isReordered,
  moveField,
  newField,
  rowState,
  startDraft,
  suggestionsFor,
} from '../edit-draft';
import { blankEntry, type EntryData } from '../entry';

function login(): EntryData {
  const e = blankEntry('login');
  e.name = 'Netflix';
  e.fields[0]!.value = 'priya@example.com';
  e.fields[1]!.value = 'hunter2';
  e.notes = 'Family plan';
  return e;
}

describe('a field’s state while editing', () => {
  it('starts unchanged, is marked edited when its value changes, and unmarked when changed back', () => {
    const entry = login();
    const [username] = startDraft(entry);
    expect(rowState(username!, entry)).toBe('same');
    expect(rowState({ ...username!, value: 'priya.s@example.com' }, entry)).toBe('edited');
    expect(rowState({ ...username!, value: 'priya@example.com' }, entry)).toBe('same');
  });

  it('marks added fields new, and fields to delete as being removed', () => {
    const entry = login();
    expect(rowState(newField('PIN', 'pin'), entry)).toBe('new');
    expect(rowState({ ...startDraft(entry)[2]!, removing: true }, entry)).toBe('removing');
  });
});

describe('the list of changes', () => {
  it('names each change, including the name and notes, and counts them in words', () => {
    const entry = login();
    const draft = startDraft(entry);
    draft[1] = { ...draft[1]!, value: 'n3w-password' };
    draft[2] = { ...draft[2]!, removing: true };
    draft.push({ ...newField('PIN', 'pin'), value: '4821' });
    const changes = draftChanges(entry, { name: 'Netflix Family', notes: entry.notes, fields: draft });
    expect(changes.filter((c) => c.change !== 'same')).toEqual([
      { label: 'Name', change: 'edited' },
      { label: 'Password', change: 'edited' },
      { label: 'Website', change: 'removed' },
      { label: 'PIN', change: 'new' },
    ]);
    expect(changeSummary(changes)).toBe('2 updated, 1 added, 1 removed');
  });

  it('has nothing to report when nothing changed', () => {
    const entry = login();
    expect(draftChanges(entry, { name: entry.name, notes: entry.notes, fields: startDraft(entry) }).every((c) => c.change === 'same')).toBe(true);
  });

  it('ignores a new field left empty', () => {
    const entry = login();
    const changes = draftChanges(entry, { name: entry.name, notes: entry.notes, fields: [...startDraft(entry), newField('PIN', 'pin')] });
    expect(changes.every((c) => c.change === 'same')).toBe(true);
  });
});

describe('saving the draft', () => {
  it('keeps the order, drops removed fields and empty new ones, and keeps everything else', () => {
    const entry = login();
    const draft = startDraft(entry);
    draft[2] = { ...draft[2]!, removing: true };
    draft.push({ ...newField('PIN', 'pin'), value: '4821' }, newField('Email', 'email'));
    const saved = applyDraft(entry, { name: ' Netflix ', notes: 'Shared', fields: draft });
    expect(saved.fields.map((f) => [f.label, f.value])).toEqual([
      ['Username', 'priya@example.com'],
      ['Password', 'hunter2'],
      ['PIN', '4821'],
    ]);
    expect(saved).toMatchObject({ name: 'Netflix', notes: 'Shared', template: 'login', favourite: false });
  });
});

describe('what can be added and removed', () => {
  it('offers the field types, visible ones first', () => {
    expect(FIELD_TYPES.map((t) => [t.label, t.hidden])).toEqual([
      ['Text', false],
      ['Number', false],
      ['Note', false],
      ['Date', false],
      ['Email', false],
      ['Phone', false],
      ['Link', false],
      ['Secret', true],
      ['PIN', true],
      ['2FA code', true],
    ]);
  });

  it('suggests the usual extras for each kind of entry, never repeating one of the kinds of field', () => {
    expect(suggestionsFor('login', []).map((s) => s.label)).toEqual(['Recovery codes', 'Security question', 'Backup email']);
    expect(suggestionsFor('bank', []).map((s) => s.label)).toEqual([
      'Transaction PIN',
      'Customer ID',
      'Security answer',
      'Recovery code',
      'IFSC code',
      'UPI PIN',
    ]);
    expect(suggestionsFor('card', []).map((s) => s.label)).toEqual(['Billing address', 'Bank helpline', 'Credit limit']);
    expect(suggestionsFor('wifi', []).map((s) => s.label)).toEqual(['Router admin password', 'Network name (SSID)']);
    expect(suggestionsFor('note', [])).toEqual([]);
    const kinds = FIELD_TYPES.map((t) => t.label);
    for (const t of ['login', 'bank', 'card', 'wifi', 'note'] as const) expect(suggestionsFor(t, []).filter((s) => kinds.includes(s.label))).toEqual([]);
  });

  it('leaves out suggestions the entry already has, whatever their case', () => {
    expect(suggestionsFor('bank', ['Customer ID', 'transaction pin']).map((s) => s.label)).toEqual([
      'Security answer',
      'Recovery code',
      'IFSC code',
      'UPI PIN',
    ]);
  });
});

describe('reordering fields', () => {
  // Rows 60 px tall, each with its gap below.
  const heights = [60, 60, 60, 60];

  it('drops a dragged row where more than half of the next row has been passed', () => {
    expect(dropIndex(heights, 1, 20)).toBe(1);
    expect(dropIndex(heights, 1, 40)).toBe(2);
    expect(dropIndex(heights, 1, 100)).toBe(3);
    expect(dropIndex(heights, 1, -40)).toBe(0);
    expect(dropIndex(heights, 0, -200)).toBe(0);
    expect(dropIndex(heights, 3, 500)).toBe(3);
  });

  it('moves a field to its new place, keeping the rest in order', () => {
    expect(moveField(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(moveField(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('notices when the fields the entry had are in a new order, ignoring added and removed ones', () => {
    const original = blankEntry('login');
    const draft = startDraft(original);
    expect(isReordered(original, draft)).toBe(false);
    expect(isReordered(original, [...draft, newField('PIN', 'pin')])).toBe(false);
    expect(isReordered(original, moveField(draft, 0, 1))).toBe(true);
  });
});

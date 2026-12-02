/**
 * Animations that start on one screen and finish on the next (unlock opening into the vault, a row growing into
 * an entry, an entry deleted then shown leaving the list). The first screen leaves a note; the next one takes it
 * once, so a later visit doesn't replay it.
 */
export type Rect = { x: number; y: number; width: number; height: number };

type Notes = {
  /** The vault opens in a circle from this point (the unlock orb's centre). */
  unlockedFrom: { x: number; y: number };
  /** The vault closed; the unlock screen shows the orb, rings and "Locked". */
  locked: true;
  /** The entry row that was tapped, for its icon to glide into the entry page's header. */
  openedFrom: { id: string; icon: Rect };
  /** An entry just saved: its row glows when the list appears. */
  saved: { id: string };
  /** An entry just moved to Trash from its page: its row leaves the list with an Undo toast. */
  trashed: { id: string; name: string };
  /** An entry just edited: its page marks the fields that changed and were added. */
  updated: { id: string; updated: string[]; added: string[] };
  /** A password from the generator, to fill in a new login. Kept in memory only, never in the address. */
  generated: { password: string };
};

const notes = new Map<keyof Notes, unknown>();

export function leave<K extends keyof Notes>(key: K, value: Notes[K]) {
  notes.set(key, value);
}

/**
 * Reads a note and forgets it a moment later. Not at once: React may run a screen's first render twice while
 * developing, and both runs must see the note; a visit a second later must not.
 */
export function take<K extends keyof Notes>(key: K): Notes[K] | undefined {
  const value = notes.get(key) as Notes[K] | undefined;
  if (value !== undefined) setTimeout(() => notes.get(key) === value && notes.delete(key), 500);
  return value;
}

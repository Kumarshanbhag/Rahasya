export type KeyAction = 'search' | 'up' | 'down' | 'open' | 'copy' | 'edit' | 'close';

type Key = { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

/**
 * The desktop vault's keyboard shortcuts: Ctrl K (⌘ K on a Mac) searches, ↑ and ↓ move through the list, Enter
 * opens, C copies the password, E edits, Esc closes. Letters and arrows are left alone while the user is typing.
 */
export function keyAction(e: Key, typing: boolean): KeyAction | null {
  const command = e.ctrlKey || e.metaKey;
  if (command && e.key.toLowerCase() === 'k') return 'search';
  if (e.key === 'Escape') return 'close';
  if (typing || command || e.altKey) return null;
  const plain: Record<string, KeyAction> = { ArrowUp: 'up', ArrowDown: 'down', Enter: 'open', c: 'copy', C: 'copy', e: 'edit', E: 'edit' };
  return plain[e.key] ?? null;
}

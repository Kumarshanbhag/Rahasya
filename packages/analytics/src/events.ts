import { ANALYTICS } from '@rahasya/config';

/**
 * The tracking plan: every event the app may send and, for each, the only properties it may carry. Every value is
 * a choice from a fixed list, a yes/no or a small whole number, so nothing typed by the person (a password, a name,
 * a website) can ever fit. Anything not listed here is refused.
 */

type Rule<T> = { allows: (value: unknown) => boolean; /** Only for the types. */ type?: T };

const oneOf = <const T extends readonly string[]>(...values: T): Rule<T[number]> => ({ allows: (v) => values.includes(v as string) });
const yesNo: Rule<boolean> = { allows: (v) => typeof v === 'boolean' };
const upTo = (max: number): Rule<number> => ({ allows: (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max });

/** How many entries, never the exact number. */
export const ENTRY_RANGES = ['0-50', '51-250', '251-1000', '1000+'] as const;
export const entryRange = (n: number): (typeof ENTRY_RANGES)[number] => (n <= 50 ? '0-50' : n <= 250 ? '51-250' : n <= 1000 ? '251-1000' : '1000+');

/** How many entries a merge changed, never the exact number. */
export const CHANGE_RANGES = ['0', '1-10', '11-50', '51+'] as const;
export const changeRange = (n: number): (typeof CHANGE_RANGES)[number] => (n === 0 ? '0' : n <= 10 ? '1-10' : n <= 50 ? '11-50' : '51+');

/** Which try this was, with the fifth and later counted together. */
export const attemptNumber = (n: number) => (n >= 5 ? '5+' : String(Math.max(1, Math.floor(n)))) as '1' | '2' | '3' | '4' | '5+';

/** Every event name. Screens call track(EVENT.VAULT_UNLOCKED, …) instead of retyping the text. */
export const EVENT = {
  SETUP_COMPLETED: 'Setup completed',
  VAULT_UNLOCKED: 'Vault unlocked',
  UNLOCK_FAILED: 'Unlock failed',
  ENTRY_ADDED: 'Entry added',
  ENTRY_EDITED: 'Entry edited',
  ENTRY_DELETED: 'Entry deleted',
  ENTRY_RESTORED: 'Entry restored',
  PASSWORD_COPIED: 'Password copied',
  PASSWORD_REVEALED: 'Password revealed',
  BACKUP_EXPORTED: 'Backup exported',
  BACKUP_RESTORED: 'Backup restored',
  UPDATED_FROM_BACKUP: 'Updated from backup',
  BACKUP_REMINDER: 'Backup reminder',
  THEME_CHANGED: 'Theme changed',
} as const;

const unlockMethod = oneOf('fingerprint', 'master password');
// 'all' is the copy button on a list row, which copies every field of the entry.
const fieldType = oneOf('text', 'number', 'note', 'date', 'email', 'phone', 'link', 'secret', 'pin', 'totp', 'all');
const changes = oneOf(...CHANGE_RANGES);

export const EVENTS = {
  [EVENT.SETUP_COMPLETED]: { recovery_key: oneOf('created', 'skipped'), fingerprint: oneOf('on', 'off'), first_backup: oneOf('now', 'later') },
  [EVENT.VAULT_UNLOCKED]: { method: unlockMethod },
  [EVENT.UNLOCK_FAILED]: { method: unlockMethod, attempt: oneOf('1', '2', '3', '4', '5+') },
  [EVENT.ENTRY_ADDED]: { template: oneOf('login', 'bank', 'card', 'wifi', 'note'), used_generator: yesNo },
  [EVENT.ENTRY_EDITED]: { fields_added: upTo(99), fields_removed: upTo(99) },
  [EVENT.ENTRY_DELETED]: {},
  [EVENT.ENTRY_RESTORED]: {},
  [EVENT.PASSWORD_COPIED]: { field_type: fieldType },
  [EVENT.PASSWORD_REVEALED]: { field_type: fieldType },
  [EVENT.BACKUP_EXPORTED]: { location: oneOf('drive', 'downloads', 'other'), entry_range: oneOf(...ENTRY_RANGES), checked: yesNo },
  [EVENT.BACKUP_RESTORED]: {
    unlocked_with: oneOf('master password', 'recovery key'),
    result: oneOf('success', 'failed checks', 'wrong password'),
  },
  [EVENT.UPDATED_FROM_BACKUP]: { added: changes, updated: changes, trashed: changes },
  [EVENT.BACKUP_REMINDER]: { action: oneOf('shown', 'backed up', 'snoozed') },
  [EVENT.THEME_CHANGED]: { theme: oneOf('glass-wallet', 'holographic'), mode: oneOf('light', 'dark', 'auto') },
} as const satisfies Record<string, Record<string, Rule<unknown>>>;

export type AnalyticsEvent = keyof typeof EVENTS;
export type EventData<E extends AnalyticsEvent> = { [K in keyof (typeof EVENTS)[E]]: (typeof EVENTS)[E][K] extends Rule<infer T> ? T : never };

/** Why an event can't be sent as it is, or nothing if it can. */
export function eventProblem(name: string, data: Record<string, unknown> = {}): string | undefined {
  if (!Object.hasOwn(EVENTS, name)) return `Unknown event "${name}"`;
  const allowed: Record<string, Rule<unknown>> = EVENTS[name as AnalyticsEvent];
  for (const [key, value] of Object.entries(data)) {
    if (!Object.hasOwn(allowed, key)) return `"${name}" has no property "${key}"`;
    if (typeof value === 'string' && value.length > ANALYTICS.maxTextLength) return `"${key}" is too long`;
    if (!allowed[key]!.allows(value)) return `"${key}" can't be ${JSON.stringify(value)}`;
  }
  return undefined;
}

import { HEALTH, HEALTH_SCORE } from '@rahasya/config';
import { mainSecret } from '@/features/vault/entry';
import type { Entry } from '@/features/vault/vault-store';
import { strengthOf } from '@/lib/password-strength';

export type Issue = 'weak' | 'reused' | 'old';
export type Finding = { entry: Entry; issues: Issue[] };

const ORDER: Issue[] = ['weak', 'reused', 'old'];

/** When an entry's password last changed: its newest earlier value's date, or when the entry was made. */
function passwordDate(entry: Entry, fieldId: string) {
  return entry.data.passwordHistory.find((p) => p.fieldId === fieldId)?.changedAt ?? entry.createdAt;
}

/**
 * How healthy the vault's passwords are, worked out on this device from the decrypted entries; nothing is sent.
 * Each entry's main password counts once. The score is the share of passwords with no problem, 0 to 100.
 * TODO(spec): the spec gives the score's range but not its formula; this is the simplest reading.
 */
export function vaultHealth(entries: Record<string, Entry>, now: Date) {
  const checked = Object.values(entries).flatMap((entry) => {
    const secret = entry.deletedAt ? undefined : mainSecret(entry.data);
    return secret ? [{ entry, secret }] : [];
  });
  const uses = new Map<string, number>();
  for (const { secret } of checked) uses.set(secret.value, (uses.get(secret.value) ?? 0) + 1);

  const findings: Finding[] = checked.map(({ entry, secret }) => {
    const issues: Issue[] = [];
    if (strengthOf(secret.value, [entry.data.name]) < HEALTH.strongEnough) issues.push('weak');
    if (uses.get(secret.value)! > 1) issues.push('reused');
    if (now.getTime() - new Date(passwordDate(entry, secret.id)).getTime() > HEALTH.oldAfterMs) issues.push('old');
    return { entry, issues };
  });

  const count = (issue: Issue) => findings.filter((f) => f.issues.includes(issue)).length;
  const healthy = findings.filter((f) => !f.issues.length).length;
  const worst = (f: Finding) => ORDER.indexOf(f.issues[0]!);
  return {
    total: checked.length,
    score: checked.length ? Math.round((HEALTH_SCORE.max * healthy) / checked.length) : null,
    counts: { weak: count('weak'), reused: count('reused'), old: count('old') },
    fixFirst: findings.filter((f) => f.issues.length).sort((a, b) => b.issues.length - a.issues.length || worst(a) - worst(b)),
  };
}

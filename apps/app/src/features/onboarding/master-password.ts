import { MASTER_PASSWORD } from '@rahasya/config';
import type { StrengthScore } from '@rahasya/ui';
import { strengthOf } from '@/lib/password-strength';

/**
 * Whether a new master password can be used, and how strong it is. It protects every backup file too, which anyone
 * holding a copy can attack offline, so it needs both a minimum length and a strong score.
 */
export function checkMasterPassword(password: string): { ok: boolean; score: StrengthScore; problem?: string } {
  const score = strengthOf(password, ['rahasya']);
  if (password.length < MASTER_PASSWORD.minLength) return { ok: false, score, problem: `Use at least ${MASTER_PASSWORD.minLength} characters` };
  if (score < MASTER_PASSWORD.minScore) return { ok: false, score, problem: 'Too easy to guess. Add more words or characters.' };
  return { ok: true, score };
}

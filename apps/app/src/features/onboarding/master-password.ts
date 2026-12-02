import { MASTER_PASSWORD } from '@rahasya/config';
import type { StrengthScore } from '@rahasya/ui';
import { strengthOf } from '@/lib/password-strength';

/**
 * Whether a new master password can be used, and how strong it is. Only a minimum length is enforced; the strength
 * score (the email address counts as a guess) is shown as advice and never blocks.
 */
export function checkMasterPassword(password: string, email: string): { ok: boolean; score: StrengthScore; problem?: string } {
  const score = strengthOf(password, [email, ...email.split(/[@.]/)]);
  if (password.length < MASTER_PASSWORD.minLength) return { ok: false, score, problem: `Use at least ${MASTER_PASSWORD.minLength} characters` };
  return { ok: true, score };
}

import { checkMasterPassword } from '../master-password';

it('rejects anything shorter than 5 characters', () => {
  expect(checkMasterPassword('abcd', 'priya@example.com')).toMatchObject({ ok: false, problem: 'Use at least 5 characters' });
});

it('accepts a weak password: the strength is shown as advice, never enforced', () => {
  const result = checkMasterPassword('password1234', 'priya@example.com');
  expect(result.ok).toBe(true);
  expect(result.problem).toBeUndefined();
  expect(result.score).toBeLessThan(3);
});

it('still rates the email address as easy to guess', () => {
  expect(checkMasterPassword('priyasharma2026', 'priyasharma2026@example.com').score).toBeLessThan(3);
});

it('rates a long passphrase as strong', () => {
  const result = checkMasterPassword('orbit candle mango thunder', 'priya@example.com');
  expect(result.ok).toBe(true);
  expect(result.score).toBeGreaterThanOrEqual(3);
});

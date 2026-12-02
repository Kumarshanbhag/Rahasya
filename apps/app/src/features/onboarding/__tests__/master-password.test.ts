import { checkMasterPassword } from '../master-password';

it('rejects anything shorter than 12 characters', () => {
  expect(checkMasterPassword('Kx9#vT2!mQ7')).toMatchObject({ ok: false, problem: 'Use at least 12 characters' });
});

it('rejects a long but easy-to-guess password', () => {
  const result = checkMasterPassword('password1234');
  expect(result).toMatchObject({ ok: false, problem: 'Too easy to guess. Add more words or characters.' });
  expect(result.score).toBeLessThan(3);
});

it('accepts a long passphrase and rates it strong', () => {
  const result = checkMasterPassword('orbit candle mango thunder');
  expect(result.ok).toBe(true);
  expect(result.score).toBeGreaterThanOrEqual(3);
});

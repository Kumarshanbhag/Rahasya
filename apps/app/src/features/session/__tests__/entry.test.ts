import { screenFor } from '../entry';

it.each([
  ['no-vault', '/welcome'],
  ['locked', '/unlock'],
  ['unlocked', '/'],
  ['loading', null],
] as const)('a %s app opens on %s', (status, path) => {
  expect(screenFor(status)).toBe(path);
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { blankEntry } from '@/features/vault/entry';
import type { Entry } from '@/features/vault/vault-store';
import { HealthScreen } from '../health-screen';

let mockEntries: Record<string, Entry> = {};
jest.mock('@/features/vault', () => ({ useVault: (select: (s: object) => unknown) => select({ entries: mockEntries }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const STRONG = 'Kx9#vT2!mQ7$wR4&zP';
function login(id: string, name: string, password: string): Entry {
  const data = blankEntry('login');
  data.name = name;
  data.fields[1]!.value = password;
  const createdAt = new Date().toISOString();
  return { id, data, groupId: null, labelIds: [], revision: 1, createdAt, updatedAt: createdAt, deletedAt: null };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockEntries = { a: login('a', 'Netflix', 'password1'), b: login('b', 'Gmail', STRONG), c: login('c', 'Amazon', STRONG), d: login('d', 'Bank', `${STRONG}x`) };
});

it('shows the score and how many passwords have each problem', async () => {
  await render(<HealthScreen />);
  expect(screen.getByRole('progressbar', { name: 'Security score' })).toHaveAccessibilityValue({ now: 25, max: 100 });
  expect(screen.getByRole('summary', { name: 'Weak, 1' })).toBeOnTheScreen();
  expect(screen.getByRole('summary', { name: 'Reused, 2' })).toBeOnTheScreen();
  expect(screen.getByRole('summary', { name: 'Older than a year, 0' })).toBeOnTheScreen();
});

it('lists what to fix first: Change opens the editor, Review opens the entry', async () => {
  await render(<HealthScreen />);
  expect(screen.getByText('Weak password')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Change Netflix' }));
  expect(router.push).toHaveBeenCalledWith('/entry/a/edit');
  await fireEvent.press(screen.getByRole('button', { name: 'Review Gmail' }));
  expect(router.push).toHaveBeenCalledWith('/entry/b');
});

it('says so when there is nothing to fix', async () => {
  mockEntries = { d: login('d', 'Bank', `${STRONG}x`) };
  await render(<HealthScreen />);
  expect(screen.getByText('Nothing to fix. Every password is strong, unique and recent.')).toBeOnTheScreen();
});

it('invites adding a password when there is nothing to check', async () => {
  mockEntries = {};
  await render(<HealthScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add a password' }));
  expect(router.push).toHaveBeenCalledWith('/entry/new');
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { blankEntry, type Template } from '@/features/vault/entry';
import type { Entry } from '@/features/vault/vault-store';
import { useDesktopSearch } from '../desktop-search';
import { VaultDesktop } from '../vault-desktop';

let mockEntries: Record<string, Entry> = {};
const mockVault = () => ({
  entries: mockEntries,
  groups: { work: { id: 'work', parentId: null, name: 'Work', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' } },
  labels: {},
  sync: jest.fn(async () => {}),
  trash: jest.fn(async () => {}),
  restore: jest.fn(async () => {}),
  save: jest.fn(async () => ({ id: 'x', conflict: false })),
});
jest.mock('@/features/vault', () => ({ useVault: (select: (s: object) => unknown) => select(mockVault()) }));
jest.mock('@/features/session', () => ({ useSession: (select: (s: object) => unknown) => select({ email: 'priya@example.com', status: 'unlocked' }) }));
jest.mock('@/features/session/auto-lock', () => ({ lockVault: jest.fn() }));
jest.mock('@/lib/clipboard', () => ({ copySecret: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

function entry(id: string, name: string, template: Template = 'login', extra: Partial<Entry> = {}): Entry {
  const data = { ...blankEntry(template), name };
  return {
    id,
    data,
    groupId: null,
    labelIds: [],
    revision: 1,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    deletedAt: null,
    ...extra,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  useDesktopSearch.setState({ query: '' });
  mockEntries = {
    a: entry('a', 'Amazon'),
    b: entry('b', 'HDFC card', 'card', { groupId: 'work' }),
    c: { ...entry('c', 'Netflix'), data: { ...blankEntry('login'), name: 'Netflix', favourite: true } },
  };
});

const detailHeader = (name: string) => screen.getAllByRole('header', { name }).length;

it('shows the list with its count, and opens the first entry beside it', async () => {
  await render(<VaultDesktop />);
  expect(screen.getByRole('header', { name: 'All items' })).toBeOnTheScreen();
  expect(screen.getByText('3 entries')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Amazon', selected: true })).toBeOnTheScreen();
  expect(detailHeader('Amazon')).toBe(1);
});

it('opens another entry from the list', async () => {
  await render(<VaultDesktop />);
  await fireEvent.press(screen.getByRole('button', { name: 'Netflix' }));
  expect(await screen.findByRole('button', { name: 'Netflix', selected: true })).toBeOnTheScreen();
});

it('filters by kind of entry, by favourites, by group and by the sidebar search', async () => {
  const { rerender } = await render(<VaultDesktop />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Cards' }));
  expect(screen.getByText('1 entry')).toBeOnTheScreen();
  await rerender(<VaultDesktop favourites />);
  expect(screen.getByRole('header', { name: 'Favourites' })).toBeOnTheScreen();
  await rerender(<VaultDesktop groupId="work" />);
  expect(screen.getByRole('header', { name: 'Work' })).toBeOnTheScreen();
  await rerender(<VaultDesktop />);
  await fireEvent.press(screen.getByRole('radio', { name: 'All' }));
  useDesktopSearch.setState({ query: 'net' });
  await rerender(<VaultDesktop />);
  expect(screen.getByText('1 entry')).toBeOnTheScreen();
});

it('adds and edits in the entry pane, and Cancel goes back to the entry', async () => {
  await render(<VaultDesktop />);
  await fireEvent.press(screen.getByRole('button', { name: 'New entry' }));
  expect(screen.getByRole('header', { name: 'New login' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByText('Nothing selected')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Amazon' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('header', { name: 'Edit login' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('button', { name: 'Edit' })).toBeOnTheScreen();
});

it('starts on what the address asked for, such as an entry to edit', async () => {
  await render(<VaultDesktop start={{ kind: 'edit', id: 'c' }} />);
  expect(screen.getByRole('header', { name: 'Edit login' })).toBeOnTheScreen();
});

it('moves between sections from the sidebar, and groups open their own list', async () => {
  await render(<VaultDesktop />);
  await fireEvent.press(screen.getByRole('button', { name: 'Security health' }));
  expect(router.replace).toHaveBeenCalledWith('/health');
  await fireEvent.press(screen.getByRole('button', { name: 'Favourites' }));
  expect(router.replace).toHaveBeenCalledWith('/?show=favourites');
  await fireEvent.press(screen.getByRole('button', { name: /^Work, / }));
  expect(router.replace).toHaveBeenCalledWith('/group/work');
});

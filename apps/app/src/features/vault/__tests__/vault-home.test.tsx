import { MessageHost } from '@rahasya/motion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { leave } from '@rahasya/motion';
import { router } from 'expo-router';
import { copySecret } from '@/lib/clipboard';
import { blankEntry } from '../entry';
import { useLabelFilter } from '../label-filter';
import type { Entry, Group, Label } from '../vault-store';
import { VaultHome } from '../vault-home';

const mockLock = jest.fn();
const mockSync = jest.fn();
const mockTrash = jest.fn();
const mockRestore = jest.fn();
let mockEntries: Record<string, Entry> = {};
let mockGroups: Record<string, Group> = {};
let mockLabels: Record<string, Label> = {};
jest.mock('@/features/session', () => ({ useSession: (select: (s: object) => unknown) => select({ email: 'priya@example.com', lock: mockLock }) }));
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) =>
    select({ entries: mockEntries, groups: mockGroups, labels: mockLabels, sync: mockSync, trash: mockTrash, restore: mockRestore }),
}));
jest.mock('@/lib/clipboard', () => ({ copySecret: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  Redirect: ({ href }: { href: string }) => require('react').createElement(require('react-native').Text, null, `Redirect to ${href}`),
  // Runs on every return to the screen; in a test the screen is shown once.
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

function entry(id: string, name: string, username: string, password = ''): Entry {
  const data = blankEntry('login');
  data.name = name;
  data.fields[0]!.value = username;
  data.fields[1]!.value = password;
  return { id, data, groupId: null, labelIds: [], revision: 1, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', deletedAt: null };
}

beforeEach(() => {
  mockSync.mockResolvedValue(undefined);
  mockTrash.mockResolvedValue(undefined);
  mockRestore.mockResolvedValue(undefined);
  mockEntries = {
    a: entry('a', 'Netflix', 'priya@example.com', 'hunter2'),
    b: entry('b', 'Amazon', 'priya.shop'),
  };
  mockGroups = {};
  mockLabels = {};
  useLabelFilter.getState().clear();
});

const group = (id: string, name: string, parentId: string | null = null): Group => ({ id, parentId, name, sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' });

it('invites a new user to add their first entry', async () => {
  mockEntries = {};
  await render(<VaultHome />);
  expect(screen.getByText('Your vault is empty')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Add your first password' }));
  expect(router.push).toHaveBeenCalledWith('/entry/new');
});

it('fetches the latest changes when it opens', async () => {
  await render(<VaultHome />);
  expect(mockSync).toHaveBeenCalled();
});

it('lists entries A to Z with their usernames', async () => {
  await render(<VaultHome />);
  const rows = screen.getAllByRole('button', { name: /^(Amazon|Netflix)$/ });
  expect(rows.map((r) => r.props.accessibilityLabel)).toEqual(['Amazon', 'Netflix']);
  expect(screen.getByText('priya.shop')).toBeOnTheScreen();
});

it('switches the order from the sort button', async () => {
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sort: Name A to Z' }));
  expect(screen.getAllByRole('button', { name: /^(Amazon|Netflix)$/ }).map((r) => r.props.accessibilityLabel)).toEqual(['Netflix', 'Amazon']);
  expect(screen.getByRole('button', { name: 'Sort: Name Z to A' })).toBeOnTheScreen();
});

it('narrows the list as the user searches, and says when nothing matches', async () => {
  await render(<VaultHome />);
  await fireEvent.changeText(screen.getByLabelText('Search'), 'net');
  expect(screen.queryByRole('button', { name: 'Amazon' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search'), 'xyz');
  expect(screen.getByText("No matches for 'xyz'")).toBeOnTheScreen();
});

it('opens an entry', async () => {
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Netflix' }));
  expect(router.push).toHaveBeenCalledWith('/entry/a');
});

it('copies every label and value of an entry straight from the list, without opening it', async () => {
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy all details of Netflix' }));
  expect(copySecret).toHaveBeenCalledWith('Name: Netflix\nUsername: priya@example.com\nPassword: hunter2');
  await fireEvent.press(screen.getByRole('button', { name: 'Copy all details of Amazon' }));
  expect(copySecret).toHaveBeenLastCalledWith('Name: Amazon\nUsername: priya.shop');
  expect(router.push).not.toHaveBeenCalled();
});

it('adds an entry and locks the vault from the header', async () => {
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add entry' }));
  expect(router.push).toHaveBeenCalledWith('/entry/new');
  await fireEvent.press(screen.getByRole('button', { name: 'Lock' }));
  // The vault closes in a circle first (instant here: tests run with reduced motion).
  await waitFor(() => expect(mockLock).toHaveBeenCalled());
  expect(router.replace).toHaveBeenCalledWith('/unlock');
});

it('says so when syncing fails, and keeps what it has', async () => {
  mockSync.mockRejectedValue(new Error("Can't reach Rahasya. Check your connection and try again."));
  await render(<VaultHome />);
  expect(await screen.findByText("Can't reach Rahasya. Check your connection and try again.")).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Netflix' })).toBeOnTheScreen();
});

it('moves between the vault, the generator, security health and Settings from the nav bar', async () => {
  await render(<VaultHome />);
  expect(screen.getByRole('tab', { name: 'Vault', selected: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('tab', { name: 'Generator' }));
  expect(router.push).toHaveBeenCalledWith('/generator');
  await fireEvent.press(screen.getByRole('tab', { name: 'Health' }));
  expect(router.push).toHaveBeenCalledWith('/health');
  await fireEvent.press(screen.getByRole('tab', { name: 'Settings' }));
  expect(router.push).toHaveBeenCalledWith('/settings');
});

it('moves an entry to Trash from its row, with Undo', async () => {
  await render(
    <>
      <VaultHome />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );
  await fireEvent(screen.getByRole('button', { name: 'Netflix' }), 'accessibilityAction', { nativeEvent: { actionName: 'delete' } });
  expect(mockTrash).toHaveBeenCalledWith('a');
  expect(await screen.findByText('Moved Netflix to Trash')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(mockRestore).toHaveBeenCalledWith('a');
});

it('shows an entry trashed from its own page leaving the list, with Undo', async () => {
  mockEntries.a = { ...mockEntries.a!, deletedAt: '2026-10-07T00:00:00Z' };
  leave('trashed', { id: 'a', name: 'Netflix' });
  await render(
    <>
      <VaultHome />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );
  expect(await screen.findByText('Moved Netflix to Trash')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(mockRestore).toHaveBeenCalledWith('a');
});

it('opens the group drawer from the menu button, with Trash in it', async () => {
  mockEntries.b = { ...mockEntries.b!, deletedAt: '2026-10-06T00:00:00Z' };
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Groups' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Trash, 1 entry' }));
  expect(router.push).toHaveBeenCalledWith('/trash');
});

describe('in a group', () => {
  beforeEach(() => {
    mockGroups = { work: group('work', 'Work'), banking: group('banking', 'Banking', 'work') };
    mockEntries.a = { ...mockEntries.a!, groupId: 'banking' };
  });

  it('shows only the entries in the group and its subgroups, under its name and the groups above it', async () => {
    await render(<VaultHome groupId="work" />);
    expect(screen.getByRole('header', { name: 'Work' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Netflix' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Amazon' })).toBeNull();
    await render(<VaultHome groupId="banking" />);
    // The group's own name stays whole on a narrow phone; the groups above it sit on the line over it.
    expect(screen.getByRole('header', { name: 'Banking' })).toBeOnTheScreen();
    expect(screen.getByText('Work')).toBeOnTheScreen();
  });

  it('says when a group is empty, and adds new entries to it', async () => {
    mockGroups.home = group('home', 'Home');
    await render(<VaultHome groupId="home" />);
    expect(screen.getByText('Nothing in Home yet')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add entry' }));
    expect(router.push).toHaveBeenCalledWith('/entry/new?group=home');
  });

  it('goes back to the vault when the group no longer exists', async () => {
    await render(<VaultHome groupId="gone" />);
    expect(screen.getByText('Redirect to /')).toBeOnTheScreen();
  });
});

it('filters the list by label from the chips under the search', async () => {
  mockLabels = { s: { id: 's', name: 'Shopping', createdAt: '2026-10-01T00:00:00Z' } };
  mockEntries.b = { ...mockEntries.b!, labelIds: ['s'] };
  await render(<VaultHome />);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Shopping' }));
  expect(screen.queryByRole('button', { name: 'Netflix' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Amazon' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Shopping' }));
  expect(screen.getByRole('button', { name: 'Netflix' })).toBeOnTheScreen();
});

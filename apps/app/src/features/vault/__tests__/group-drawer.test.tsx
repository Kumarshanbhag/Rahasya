import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { blankEntry } from '../entry';
import { GroupDrawer } from '../group-drawer';
import { useLabelFilter } from '../label-filter';
import type { Entry, Group, Label } from '../vault-store';

const mockAddGroup = jest.fn();
const mockRenameGroup = jest.fn();
const mockDeleteGroup = jest.fn();
const mockAddLabel = jest.fn();
const mockRenameLabel = jest.fn();
const mockDeleteLabel = jest.fn();
let mockEntries: Record<string, Entry> = {};
let mockGroups: Record<string, Group> = {};
let mockLabels: Record<string, Label> = {};
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) =>
    select({
      entries: mockEntries,
      groups: mockGroups,
      labels: mockLabels,
      addGroup: mockAddGroup,
      renameGroup: mockRenameGroup,
      deleteGroup: mockDeleteGroup,
      addLabel: mockAddLabel,
      renameLabel: mockRenameLabel,
      deleteLabel: mockDeleteLabel,
    }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

function entry(id: string, groupId: string | null, deletedAt: string | null = null): Entry {
  return { id, data: blankEntry('login'), groupId, labelIds: [], revision: 1, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-10-01T00:00:00Z', deletedAt };
}
const group = (id: string, name: string, parentId: string | null = null): Group => ({ id, parentId, name, sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' });

const onClose = jest.fn();
const open = (groupId?: string) => render(<GroupDrawer visible onClose={onClose} groupId={groupId} sort="name-asc" />);

beforeEach(() => {
  jest.clearAllMocks();
  useLabelFilter.getState().clear();
  mockEntries = { a: entry('a', 'work'), b: entry('b', 'banking'), c: entry('c', null), d: entry('d', null, '2026-10-05T00:00:00Z') };
  mockGroups = { work: group('work', 'Work'), banking: group('banking', 'Banking', 'work'), home: group('home', 'Home') };
  mockLabels = { p: { id: 'p', name: 'Personal', createdAt: '2026-10-01T00:00:00Z' } };
  mockAddGroup.mockResolvedValue('new');
  mockAddLabel.mockResolvedValue('new');
  mockRenameGroup.mockResolvedValue(undefined);
  mockDeleteGroup.mockResolvedValue(undefined);
  mockDeleteLabel.mockResolvedValue(undefined);
});

it('shows all items, the groups with their counts, the labels and Trash', async () => {
  await open();
  expect(screen.getByRole('button', { name: 'All items, 3 entries', selected: true })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Work, 2 entries' })).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: 'Personal' })).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Trash, 1 entry' })).toBeOnTheScreen();
});

it('opens a group from the vault list and closes', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Home, 0 entries' }));
  expect(router.push).toHaveBeenCalledWith('/group/home');
  expect(onClose).toHaveBeenCalled();
});

it('switches group in place, and goes back to all items from a group', async () => {
  await open('work');
  await fireEvent.press(screen.getByRole('button', { name: 'Home, 0 entries' }));
  expect(router.replace).toHaveBeenCalledWith('/group/home');
  await fireEvent.press(screen.getByRole('button', { name: 'All items, 3 entries' }));
  expect(router.back).toHaveBeenCalled();
});

it('filters by label without closing', async () => {
  await open();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Personal' }));
  expect(useLabelFilter.getState().selected).toEqual(['p']);
  expect(onClose).not.toHaveBeenCalled();
});

it('creates a group from edit mode', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit groups and labels' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New group' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Travel');
  await fireEvent.press(screen.getByRole('button', { name: 'Add group' }));
  expect(mockAddGroup).toHaveBeenCalledWith('Travel', null);
});

it('renames a group, adds a subgroup, and deletes a group after asking', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit groups and labels' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Work' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Office');
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(mockRenameGroup).toHaveBeenCalledWith('work', 'Office');

  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Work' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New subgroup' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Cards');
  await fireEvent.press(screen.getByRole('button', { name: 'Add group' }));
  expect(mockAddGroup).toHaveBeenCalledWith('Cards', 'work');

  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  await fireEvent.press(screen.getByRole('button', { name: 'Edit Work' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete group' }));
  expect(screen.getByText('Delete Work and the 1 group inside it? The 2 entries in them stay in your vault.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  expect(mockDeleteGroup).toHaveBeenCalledWith('work');
});

it('offers no subgroup at the deepest level', async () => {
  mockGroups = { ...mockGroups, hdfc: group('hdfc', 'HDFC', 'banking') };
  await open('hdfc');
  await fireEvent.press(screen.getByRole('button', { name: 'Edit groups and labels' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Edit HDFC' }));
  expect(screen.queryByRole('button', { name: 'New subgroup' })).toBeNull();
});

it('adds and deletes labels from edit mode', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit groups and labels' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New label' }));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Shopping');
  await fireEvent.press(screen.getByRole('button', { name: 'Add label' }));
  expect(mockAddLabel).toHaveBeenCalledWith('Shopping');

  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Personal' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete label' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  expect(mockDeleteLabel).toHaveBeenCalledWith('p');
});

it('keeps a name from being empty', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit groups and labels' }));
  await fireEvent.press(screen.getByRole('button', { name: 'New group' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add group' }));
  expect(screen.getByText('Give it a name')).toBeOnTheScreen();
  expect(mockAddGroup).not.toHaveBeenCalled();
});

it('goes to Trash', async () => {
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Trash, 1 entry' }));
  expect(router.push).toHaveBeenCalledWith('/trash');
  expect(onClose).toHaveBeenCalled();
});

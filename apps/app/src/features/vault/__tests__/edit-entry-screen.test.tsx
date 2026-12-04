import { MessageHost } from '@rahasya/motion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { EditEntryScreen } from '../edit-entry-screen';
import { blankEntry, type EntryData } from '../entry';
import type { Entry } from '../vault-store';

const mockSave = jest.fn();
let mockEntry: Entry;
const mockGroups = {
  work: { id: 'work', parentId: null, name: 'Work', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
  banking: { id: 'banking', parentId: 'work', name: 'Banking', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
};
const mockLabels = { s: { id: 's', name: 'Shopping', createdAt: '2026-10-01T00:00:00Z' } };
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) => select({ entries: { e1: mockEntry }, save: mockSave, groups: mockGroups, labels: mockLabels }),
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => ({ id: 'e1' }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

function netflix(): Entry {
  const data = blankEntry('login');
  data.name = 'Netflix';
  data.fields[0]!.value = 'priya@example.com';
  data.fields[1]!.value = 'hunter2';
  data.fields[2]!.value = 'netflix.com';
  return {
    id: 'e1',
    data,
    groupId: 'g1',
    labelIds: ['l1'],
    revision: 3,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: '2026-10-01T00:00:00Z',
    deletedAt: null,
  };
}

const saved = () => mockSave.mock.calls[0]![0] as { id: string; data: EntryData; groupId: string; labelIds: string[] };

beforeEach(() => {
  mockEntry = netflix();
  mockSave.mockReset().mockResolvedValue({ id: 'e1', conflict: false });
});

it('shows the entry ready to edit: only the name is required, and every field can be removed', async () => {
  await render(<EditEntryScreen />);
  expect(screen.getByRole('header', { name: 'Edit login' })).toBeOnTheScreen();
  expect(screen.getByLabelText('Username')).toHaveDisplayValue('priya@example.com');
  expect(screen.getAllByText('Required')).toHaveLength(1);
  for (const label of ['Username', 'Password', 'Website']) expect(screen.getByRole('button', { name: `Remove ${label}` })).toBeOnTheScreen();
});

it('marks an edited value and counts the unsaved changes; changing it back clears both', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Username'), 'priya.s@example.com');
  expect(screen.getByText('Edited')).toBeOnTheScreen();
  expect(screen.getByText('1 unsaved change')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Username'), 'priya@example.com');
  expect(screen.queryByText('Edited')).toBeNull();
  expect(screen.queryByText(/unsaved/)).toBeNull();
});

it('marks a field to be removed, with Undo until saved', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Website' }));
  expect(screen.getByText('Will be removed')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByText('Will be removed')).toBeNull();
});

it('adds a field from the sheet, tagged New', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add field' }));
  expect(screen.getByText('2FA code')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'PIN, hidden' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add this field' }));
  expect(screen.getByText('New')).toBeOnTheScreen();
  expect(screen.getByLabelText('PIN')).toBeOnTheScreen();
});

it('names a new field anything, but not the same as one the entry has', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add field' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Secret, hidden' }));
  expect(screen.getByLabelText('Field name')).toHaveDisplayValue('Secret');
  await fireEvent.changeText(screen.getByLabelText('Field name'), 'password');
  await fireEvent.press(screen.getByRole('button', { name: 'Add this field' }));
  expect(screen.getByText('This entry already has a field called password')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Field name'), '  Locker code ');
  await fireEvent.press(screen.getByRole('button', { name: 'Add this field' }));
  expect(screen.getByLabelText('Locker code')).toBeOnTheScreen();
});

it('says there is nothing to save when nothing changed', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Nothing to save yet')).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();
});

it('needs a name', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), '  ');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('Give this entry a name')).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();
});

it('saves the changes in place, keeping its group and labels, then goes back with a summary', async () => {
  await render(
    <>
      <EditEntryScreen />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );
  await fireEvent.changeText(screen.getByLabelText('Password'), 'n3w-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Website' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add field' }));
  await fireEvent.press(screen.getByRole('button', { name: 'PIN, hidden' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Add this field' }));
  await fireEvent.changeText(screen.getByLabelText('PIN'), '4821');
  expect(screen.getByText('3 unsaved changes')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));

  expect(saved()).toMatchObject({ id: 'e1', groupId: 'g1', labelIds: ['l1'] });
  expect(saved().data.fields.map((f) => [f.label, f.value])).toEqual([
    ['Username', 'priya@example.com'],
    ['Password', 'n3w-password'],
    ['PIN', '4821'],
  ]);
  await waitFor(() => expect(router.back).toHaveBeenCalled());
  expect(await screen.findByText('1 updated, 1 added, 1 removed')).toBeOnTheScreen();
});

it('keeps the edits and explains when saving fails', async () => {
  mockSave.mockRejectedValue(new Error("Can't reach Rahasya. Check your connection and try again."));
  await render(<EditEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Password'), 'n3w-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(await screen.findByText("Can't reach Rahasya. Check your connection and try again.")).toBeOnTheScreen();
  expect(screen.getByLabelText('Password')).toHaveDisplayValue('n3w-password');
  expect(router.back).not.toHaveBeenCalled();
});

it('keeps the list of changes it saved, even though the vault updates the entry as the save returns', async () => {
  // The store replaces the entry with the saved version straight away, while the update animation still plays.
  mockSave.mockImplementation(async ({ data }: { data: EntryData }) => {
    mockEntry = { ...mockEntry, data };
    return { id: 'e1', conflict: false };
  });
  const { rerender } = await render(
    <>
      <EditEntryScreen />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );
  await fireEvent.changeText(screen.getByLabelText('Password'), 'n3w-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  await rerender(
    <>
      <EditEntryScreen />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );
  expect(await screen.findByText('1 updated')).toBeOnTheScreen();
});

it('counts moving to another group or changing labels as changes, and saves them', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Group: No group' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Work/ }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Shopping' }));
  expect(screen.getByText('2 unsaved changes')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(saved()).toMatchObject({ groupId: 'work', labelIds: ['l1', 's'] });
});

it('moves fields up and down for screen readers and keyboards, counting it as a change, and saves the new order', async () => {
  await render(<EditEntryScreen />);
  const move = (label: string, actionName: 'moveUp' | 'moveDown') =>
    fireEvent(screen.getByRole('button', { name: `Reorder ${label}` }), 'accessibilityAction', { nativeEvent: { actionName } });
  await move('Website', 'moveUp');
  await move('Website', 'moveUp');
  expect(screen.getByText('1 unsaved change')).toBeOnTheScreen();
  await move('Website', 'moveDown');
  await move('Website', 'moveDown');
  expect(screen.queryByText(/unsaved change/)).toBeNull();
  await move('Password', 'moveUp');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(saved().data.fields.map((f) => f.label)).toEqual(['Password', 'Username', 'Website']);
});

it('checks only what was changed, so an old value saved before the checks never blocks a save', async () => {
  mockEntry.data.fields[2]!.value = 'my bank site';
  await render(<EditEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Username'), 'priya2@example.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
});

it('won’t save a changed value that is clearly wrong', async () => {
  await render(<EditEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Website'), 'still not a site');
  await fireEvent.press(screen.getByRole('button', { name: 'Save changes' }));
  expect(screen.getByText('This doesn’t look like a web address')).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();
});

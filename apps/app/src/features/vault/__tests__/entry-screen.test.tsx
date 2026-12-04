import { fireEvent, render, screen } from '@testing-library/react-native';
import { leave } from '@rahasya/motion';
import { router } from 'expo-router';
import { track } from '@rahasya/analytics';
import { copySecret } from '@/lib/clipboard';
import { blankEntry } from '../entry';
import { EntryScreen } from '../entry-screen';
import type { Entry } from '../vault-store';

const mockSave = jest.fn();
const mockTrash = jest.fn();
let mockEntries: Record<string, Entry> = {};
const mockGroups = {
  work: { id: 'work', parentId: null, name: 'Work', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
  banking: { id: 'banking', parentId: 'work', name: 'Banking', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
};
const mockLabels = { s: { id: 's', name: 'Shopping', createdAt: '2026-10-01T00:00:00Z' } };
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) => select({ entries: mockEntries, save: mockSave, trash: mockTrash, groups: mockGroups, labels: mockLabels }),
}));
jest.mock('@/lib/clipboard', () => ({ copySecret: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'e1' }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => {
  const data = blankEntry('bank');
  data.name = 'HDFC Bank';
  data.fields[2]!.value = 'priya.s84';
  data.fields[3]!.value = 'Qv7#mR2!tL9x';
  data.fields[4]!.value = '4821';
  data.passwordHistory = [{ fieldId: data.fields[3]!.id, label: 'Password', value: 'older password', changedAt: '2026-09-01T00:00:00.000Z' }];
  mockEntries = {
    e1: { id: 'e1', data, groupId: null, labelIds: [], revision: 3, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', deletedAt: null },
  };
  mockSave.mockResolvedValue({ id: 'e1', conflict: false });
  mockTrash.mockResolvedValue(undefined);
});

it('shows the entry with visible fields in full and hidden ones masked', async () => {
  await render(<EntryScreen />);
  expect(screen.getByRole('header', { name: 'HDFC Bank' })).toBeOnTheScreen();
  expect(screen.getByText('priya.s84')).toBeOnTheScreen();
  expect(screen.queryByText('Qv7#mR2!tL9x')).toBeNull();
  expect(screen.queryByText('4821')).toBeNull();
  expect(screen.getByRole('button', { name: 'Show Transaction PIN' })).toBeOnTheScreen();
});

it('copies the transaction PIN without showing it', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy Transaction PIN' }));
  expect(copySecret).toHaveBeenCalledWith('4821');
  expect(screen.queryByText('4821')).toBeNull();
});

it('counts copies and reveals by kind of field only, never with what is in it', async () => {
  await render(<EntryScreen />);
  jest.mocked(track).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Copy Password' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Show Transaction PIN' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Copy Net-banking username' }));
  expect(jest.mocked(track).mock.calls).toEqual([
    ['Password copied', { field_type: 'secret' }],
    ['Password revealed', { field_type: 'pin' }],
    ['Password copied', { field_type: 'text' }],
  ]);
  const sent = JSON.stringify(jest.mocked(track).mock.calls);
  for (const value of ['Qv7#mR2!tL9x', '4821', 'priya.s84', 'HDFC', 'older password']) expect(sent).not.toContain(value);
});

it('copies a visible value too', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy Net-banking username' }));
  expect(copySecret).toHaveBeenCalledWith('priya.s84');
});

it('shows every field the edit page has, the name included, each with copy', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy Bank' }));
  expect(copySecret).toHaveBeenCalledWith('HDFC Bank');
});

it('stars and unstars the entry', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add to favourites' }));
  expect(mockSave).toHaveBeenCalledWith({ id: 'e1', data: expect.objectContaining({ favourite: true }), groupId: null, labelIds: [] });
});

it('lists earlier passwords, masked', async () => {
  await render(<EntryScreen />);
  expect(screen.getByText('Earlier passwords')).toBeOnTheScreen();
  expect(screen.queryByText('older password')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Copy Password, changed / }));
  expect(copySecret).toHaveBeenCalledWith('older password');
});

it('moves the entry to Trash and goes back', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Move to Trash' }));
  expect(mockTrash).toHaveBeenCalledWith('e1');
  expect(router.back).toHaveBeenCalled();
});

it('says so when the entry is gone', async () => {
  mockEntries = {};
  await render(<EntryScreen />);
  expect(screen.getByText("This entry isn't in your vault")).toBeOnTheScreen();
});

it('opens the entry for editing', async () => {
  await render(<EntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(router.push).toHaveBeenCalledWith('/entry/e1/edit');
});

it('after saving changes, marks the fields that were updated and added', async () => {
  leave('updated', { id: 'e1', updated: ['Password'], added: ['Transaction PIN'] });
  await render(<EntryScreen />);
  expect(await screen.findByText('Updated')).toBeOnTheScreen();
  expect(screen.getByText('Added')).toBeOnTheScreen();
});

it('shows where the entry is filed: its group path and labels', async () => {
  mockEntries.e1 = { ...mockEntries.e1!, groupId: 'banking', labelIds: ['s'] };
  await render(<EntryScreen />);
  expect(screen.getByText('Work › Banking')).toBeOnTheScreen();
  expect(screen.getByText('Shopping')).toBeOnTheScreen();
});

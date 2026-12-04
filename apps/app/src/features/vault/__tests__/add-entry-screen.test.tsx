import { leave } from '@rahasya/motion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AddEntryScreen } from '../add-entry-screen';
import type { EntryData } from '../entry';

const mockSave = jest.fn();
let mockParams: { group?: string } = {};
const mockGroups = {
  work: { id: 'work', parentId: null, name: 'Work', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
  banking: { id: 'banking', parentId: 'work', name: 'Banking', sortOrder: 0, createdAt: '2026-10-01T00:00:00Z' },
};
const mockLabels = { s: { id: 's', name: 'Shopping', createdAt: '2026-10-01T00:00:00Z' } };
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) => select({ save: mockSave, entries: {}, groups: mockGroups, labels: mockLabels }),
}));
jest.mock('@rahasya/crypto', () => ({ generatePassword: () => 'G3nerated!Pass#9' }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => mockParams }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const saved = () => mockSave.mock.calls[0]![0].data as EntryData;
const valueOf = (data: EntryData, label: string) => data.fields.find((f) => f.label === label)?.value;

beforeEach(() => {
  mockParams = {};
  mockSave.mockReset().mockResolvedValue({ id: 'e1', conflict: false });
});

it('starts as a login: name, username, password, website', async () => {
  await render(<AddEntryScreen />);
  expect(screen.getByRole('button', { name: 'Login' })).toBeSelected();
  for (const label of ['Name', 'Username', 'Password', 'Website', 'Notes']) expect(screen.getByLabelText(label)).toBeOnTheScreen();
});

it('switches the fields when another kind of entry is chosen', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Bank' }));
  expect(screen.getByLabelText('Bank')).toBeOnTheScreen();
  expect(screen.getByLabelText('Transaction PIN')).toBeOnTheScreen();
  expect(screen.queryByLabelText('Website')).toBeNull();
});

it('keeps what was typed when the kind of entry changes', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Office');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'emp-042');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'hunter2 hunter2');
  await fireEvent.press(screen.getByRole('button', { name: 'Wi-Fi' }));
  expect(screen.getByLabelText('Password')).toHaveDisplayValue('hunter2 hunter2');
  await fireEvent.press(screen.getByRole('button', { name: 'Secure note' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));

  expect(saved().template).toBe('note');
  expect(valueOf(saved(), 'Username')).toBe('emp-042');
  expect(valueOf(saved(), 'Password')).toBe('hunter2 hunter2');
});

it('only needs a name', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  expect(screen.getByText('Give this entry a name')).toBeOnTheScreen();
  expect(mockSave).not.toHaveBeenCalled();
});

it('generates a strong password on request and rates it', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Generate Password' }));
  expect(screen.getByLabelText('Password')).toHaveDisplayValue('G3nerated!Pass#9');
  expect(screen.getByLabelText('Password strength')).toBeOnTheScreen();
});

it('saves what was typed, then goes back to the vault', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Netflix');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'priya@example.com');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'hunter2 hunter2');
  await fireEvent.changeText(screen.getByLabelText('Notes'), 'Family plan');
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));

  expect(saved()).toMatchObject({ template: 'login', name: 'Netflix', notes: 'Family plan' });
  expect(valueOf(saved(), 'Username')).toBe('priya@example.com');
  expect(valueOf(saved(), 'Password')).toBe('hunter2 hunter2');
  // Leaves once the entry is saved and the sealing animation has played (instant here: reduced motion).
  await waitFor(() => expect(router.back).toHaveBeenCalled());
});

it('keeps the form and explains when saving fails', async () => {
  mockSave.mockRejectedValue(new Error("Can't reach Rahasya. Check your connection and try again."));
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Netflix');
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  expect(await screen.findByText("Can't reach Rahasya. Check your connection and try again.")).toBeOnTheScreen();
  expect(screen.getByLabelText('Name')).toHaveDisplayValue('Netflix');
  expect(router.back).not.toHaveBeenCalled();
});

it('cancels without saving', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(router.back).toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
});

it('puts a new entry in the group it was added from, with the labels chosen', async () => {
  mockParams = { group: 'work' };
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Netflix');
  expect(screen.getByRole('button', { name: 'Group: Work' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Shopping' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(mockSave.mock.calls[0]![0]).toMatchObject({ groupId: 'work', labelIds: ['s'] });
});

it('chooses a group from a sheet, including no group', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Group: No group' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Expand Work' }));
  await fireEvent.press(screen.getByRole('button', { name: /^Banking/ }));
  expect(screen.getByRole('button', { name: 'Group: Work › Banking' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Group: Work › Banking' }));
  await fireEvent.press(screen.getByRole('button', { name: 'No group', selected: false }));
  expect(screen.getByRole('button', { name: 'Group: No group' })).toBeOnTheScreen();
});

it('fills in a password brought from the generator', async () => {
  jest.useFakeTimers();
  leave('generated', { password: 'Kx9#vT2!mQ7$wR4&zP' });
  await render(<AddEntryScreen />);
  expect(screen.getByLabelText('Password').props.value).toBe('Kx9#vT2!mQ7$wR4&zP');
  // The note lingers half a second after it is read; let it go so the next test starts with an empty form.
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

it('removes any field and adds others, with suggestions for the kind of entry', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Netflix');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Website' }));
  expect(screen.queryByLabelText('Website')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Add field' }));
  expect(screen.getByText('Suggested for this entry')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Recovery codes, hidden' }));
  await fireEvent.changeText(screen.getByLabelText('Recovery codes'), 'ABCD-1234');
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  const labels = saved().fields.map((f) => f.label);
  expect(labels).not.toContain('Website');
  expect(saved().fields.find((f) => f.label === 'Recovery codes')).toMatchObject({ kind: 'secret', value: 'ABCD-1234' });
});

it('drops what was typed into a removed field', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Netflix');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'priya@example.com');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Username' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  await waitFor(() => expect(mockSave).toHaveBeenCalled());
  expect(saved().fields.map((f) => f.label)).not.toContain('Username');
});

it('offers Generate and a strength bar on password fields only, not on a card number', async () => {
  await render(<AddEntryScreen />);
  expect(screen.getByRole('button', { name: 'Generate Password' })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Card' }));
  await fireEvent.changeText(screen.getByLabelText('Card number'), '4111111111111111');
  expect(screen.queryByRole('button', { name: /^Generate/ })).toBeNull();
  expect(screen.queryByRole('progressbar', { name: 'Password strength' })).toBeNull();
});

it('won’t save a field that is clearly wrong, and says which', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Mail');
  await fireEvent.changeText(screen.getByLabelText('Website'), 'not a site');
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  expect(mockSave).not.toHaveBeenCalled();
  expect(screen.getByText('This doesn’t look like a web address')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText('Website'), 'mail.example.com');
  expect(screen.queryByText('This doesn’t look like a web address')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Save to vault' }));
  expect(valueOf(saved(), 'Website')).toBe('mail.example.com');
});

it('a card’s expiry is typed as MM/YY', async () => {
  await render(<AddEntryScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Card' }));
  await fireEvent.changeText(screen.getByLabelText('Expiry'), '0829');
  expect(screen.getByLabelText('Expiry')).toHaveDisplayValue('08/29');
});

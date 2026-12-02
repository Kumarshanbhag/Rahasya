import { MessageHost } from '@rahasya/motion';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { blankEntry } from '../entry';
import { TrashScreen } from '../trash-screen';
import type { Entry } from '../vault-store';

const mockRestore = jest.fn();
const mockPurge = jest.fn();
let mockEntries: Record<string, Entry> = {};
jest.mock('@/features/vault', () => ({
  useVault: (select: (s: object) => unknown) => select({ entries: mockEntries, restore: mockRestore, purge: mockPurge }),
}));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const DAY = 24 * 60 * 60 * 1000;
function entry(id: string, name: string, deletedDaysAgo: number | null): Entry {
  const data = blankEntry('login');
  data.name = name;
  const deletedAt = deletedDaysAgo === null ? null : new Date(Date.now() - deletedDaysAgo * DAY).toISOString();
  return { id, data, groupId: null, labelIds: [], revision: 1, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', deletedAt };
}

const withHost = () =>
  render(
    <>
      <TrashScreen />
      <MessageHost accent={['#6B4CFF', '#F472B6']} />
    </>,
  );

beforeEach(() => {
  mockEntries = { a: entry('a', 'Netflix', 2), b: entry('b', 'Old bank', 29.5), c: entry('c', 'Gmail', null) };
  mockRestore.mockReset().mockResolvedValue(undefined);
  mockPurge.mockReset().mockResolvedValue(undefined);
});

it('lists what is in Trash with the days left before it is deleted forever', async () => {
  await render(<TrashScreen />);
  expect(screen.getByRole('header', { name: 'Trash' })).toBeOnTheScreen();
  expect(screen.getByText('Netflix')).toBeOnTheScreen();
  expect(screen.getByText('28 days left')).toBeOnTheScreen();
  expect(screen.getByText('1 day left')).toBeOnTheScreen();
  expect(screen.queryByText('Gmail')).toBeNull();
});

it('says when Trash is empty', async () => {
  mockEntries = { c: entry('c', 'Gmail', null) };
  await render(<TrashScreen />);
  expect(screen.getByText('Trash is empty')).toBeOnTheScreen();
});

it('restores an entry exactly as it was', async () => {
  await withHost();
  await fireEvent.press(screen.getByRole('button', { name: 'Restore Netflix' }));
  expect(mockRestore).toHaveBeenCalledWith('a');
  expect(await screen.findByText('Restored Netflix')).toBeOnTheScreen();
});

it('asks before deleting forever, and does nothing if cancelled', async () => {
  await render(<TrashScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Delete Netflix forever' }));
  expect(screen.getByText('Delete Netflix forever?')).toBeOnTheScreen();
  expect(screen.getByText("It can't be brought back, on any device.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(mockPurge).not.toHaveBeenCalled();
  expect(screen.queryByText('Delete Netflix forever?')).toBeNull();
});

it('deletes forever once confirmed', async () => {
  await withHost();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete Netflix forever' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete forever' }));
  expect(mockPurge).toHaveBeenCalledWith('a');
  expect(await screen.findByText('Deleted Netflix forever')).toBeOnTheScreen();
});

it('explains when it can’t reach the server', async () => {
  mockRestore.mockRejectedValue(new Error("Can't reach Rahasya. Check your connection and try again."));
  await render(<TrashScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Restore Netflix' }));
  await waitFor(() => expect(screen.getByText("Can't reach Rahasya. Check your connection and try again.")).toBeOnTheScreen());
});

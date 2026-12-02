import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import type { CheckedBackup } from '../backup';
import * as actions from '../backup-actions';
import { BackupScreen } from '../backup-screen';

const OTHER = { header: { entryCount: 7, createdAt: '2026-11-20T10:00:00.000Z', vaultId: 'other' }, sealed: 'x' } as unknown as CheckedBackup;
jest.mock('../backup-actions', () => ({
  chooseBackup: jest.fn(),
  exportBackup: jest.fn(),
  updateFromBackup: jest.fn(),
  isOtherVault: jest.fn((b: { header: { vaultId: string } }) => b.header.vaultId !== 'mine'),
  replaceWithBackup: jest.fn(),
}));
const mockActions = jest.mocked(actions);
const mockConfirm = jest.fn();
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ fingerprint: 'ready', confirm: mockConfirm, adoptPassword: jest.fn(), lastBackup: undefined }),
}));
jest.mock('@/features/vault', () => ({ useVault: (select: (s: object) => unknown) => select({ entries: { a: {}, b: {}, c: {} } }) }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

async function pickOtherVault() {
  mockConfirm.mockResolvedValue(true);
  mockActions.chooseBackup.mockResolvedValue(OTHER);
  await render(<BackupScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Update from backup' }));
  expect(await screen.findByText('This backup is from a different vault')).toBeOnTheScreen();
}

it('warns that a backup of a different vault would replace everything here, and merges nothing', async () => {
  await pickOtherVault();
  expect(screen.getByText(/deletes everything here \(3 entries\)/)).toBeOnTheScreen();
  expect(screen.getByText(/7 entries/)).toBeOnTheScreen();
  expect(mockActions.updateFromBackup).not.toHaveBeenCalled();
});

it('keeps this vault when asked', async () => {
  await pickOtherVault();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep this vault' }));
  expect(screen.getByRole('button', { name: 'Export backup' })).toBeOnTheScreen();
  expect(mockActions.replaceWithBackup).not.toHaveBeenCalled();
});

it('replaces the vault with the backup’s master password, then closes to the vault', async () => {
  mockActions.replaceWithBackup.mockResolvedValue(undefined);
  await pickOtherVault();
  expect(screen.getByRole('button', { name: 'Replace this vault' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('The backup’s master password'), 'the other password');
  await fireEvent.press(screen.getByRole('button', { name: 'Replace this vault' }));
  expect(mockActions.replaceWithBackup).toHaveBeenCalledWith(OTHER, 'the other password');
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
});

it('stays on the warning and says why when the password is wrong', async () => {
  mockActions.replaceWithBackup.mockRejectedValue(new Error('Incorrect master password for this backup.'));
  await pickOtherVault();
  await fireEvent.changeText(screen.getByLabelText('The backup’s master password'), 'wrong');
  await fireEvent.press(screen.getByRole('button', { name: 'Replace this vault' }));
  expect(await screen.findByText('Incorrect master password for this backup.')).toBeOnTheScreen();
  expect(router.replace).not.toHaveBeenCalled();
});

it('can export this vault first, from the warning', async () => {
  mockActions.exportBackup.mockResolvedValue({ entries: 3 });
  await pickOtherVault();
  await fireEvent.press(screen.getByRole('button', { name: 'Export this vault first' }));
  expect(mockActions.exportBackup).toHaveBeenCalled();
  expect(await screen.findByText('Backup saved and checked: 3 entries.')).toBeOnTheScreen();
  expect(screen.getByText('This backup is from a different vault')).toBeOnTheScreen();
});

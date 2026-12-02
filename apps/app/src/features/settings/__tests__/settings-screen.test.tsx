import { ThemeSpreadHost } from '@rahasya/motion';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as ReactNative from 'react-native';
import { useAutoLockSetting } from '@/features/session/auto-lock';
import { useThemeChoice } from '@/theme/theme-choice';
import { SettingsScreen } from '../settings-screen';

const mockSetFingerprint = jest.fn();
const mockLock = jest.fn();
const mockState = {
  fingerprint: 'off' as string,
  hasRecoveryKey: false,
  lastBackup: undefined as undefined | { at: string; entries: number },
  fingerprintAvailable: jest.fn(async () => true),
  setFingerprint: mockSetFingerprint,
  lock: mockLock,
};
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select(mockState),
  session: { getState: () => mockState },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(async () => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
  mockSetFingerprint.mockResolvedValue(undefined);
  Object.assign(mockState, { fingerprint: 'off', hasRecoveryKey: false, lastBackup: undefined });
  await act(() => useThemeChoice.setState({ mode: 'auto', nightTheme: 'glass-wallet' }));
});

it('chooses a theme: a night theme switches to Dark, Daylight to Light', async () => {
  // The new theme spreads in a circle first, drawn by the host (instant here: tests run with reduced motion).
  await render(
    <>
      <SettingsScreen />
      <ThemeSpreadHost />
    </>,
  );
  const tap = { nativeEvent: { pageX: 100, pageY: 300 } };
  expect(screen.getByRole('radio', { name: 'Auto', checked: true })).toBeOnTheScreen();
  expect(screen.getByRole('radio', { name: 'Daylight', checked: true })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'Holographic' }), tap);
  await waitFor(() => expect(useThemeChoice.getState()).toMatchObject({ mode: 'dark', nightTheme: 'holographic' }));
  expect(screen.getByRole('radio', { name: 'Holographic', checked: true })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('radio', { name: 'Daylight' }), tap);
  await waitFor(() => expect(useThemeChoice.getState().mode).toBe('light'));

  await fireEvent.press(screen.getByRole('radio', { name: 'Auto' }));
  await waitFor(() => expect(useThemeChoice.getState().mode).toBe('auto'));
});

it('turns fingerprint unlock on, and shows whether it is on', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Fingerprint unlock, Off' }));
  expect(mockSetFingerprint).toHaveBeenCalledWith(true);
});

it('opens the master password, recovery key and backup pages', async () => {
  mockState.lastBackup = { at: '2026-11-20T10:00:00.000Z', entries: 12 };
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Change master password' }));
  expect(router.push).toHaveBeenCalledWith('/settings/master-password');
  await fireEvent.press(screen.getByRole('button', { name: 'Recovery key, None' }));
  expect(router.push).toHaveBeenCalledWith('/settings/recovery-key');
  await fireEvent.press(screen.getByRole('button', { name: `Backup and restore, Last ${new Date('2026-11-20T10:00:00.000Z').toLocaleDateString()}` }));
  expect(router.push).toHaveBeenCalledWith('/settings/backup');
});

it('locks the vault now', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Lock now' }));
  expect(mockLock).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/unlock');
});

it('chooses how long the vault stays open while untouched', async () => {
  useAutoLockSetting.setState({ minutes: 5 });
  await render(<SettingsScreen />);
  expect(screen.getByRole('radio', { name: '5 min', checked: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: '15 min' }));
  expect(useAutoLockSetting.getState().minutes).toBe(15);
});

it('chooses whether leaving the app locks at once or after 30 s', async () => {
  useAutoLockSetting.setState({ background: 'immediately' });
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'After 30 s' }));
  expect(useAutoLockSetting.getState().background).toBe('grace');
});

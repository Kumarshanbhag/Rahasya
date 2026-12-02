import { ThemeSpreadHost } from '@rahasya/motion';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import * as ReactNative from 'react-native';
import { useAutoLockSetting } from '@/features/session/auto-lock';
import { useThemeChoice } from '@/theme/theme-choice';
import { SettingsScreen } from '../settings-screen';

const mockSignOut = jest.fn();
const mockApi = {
  listDevices: jest.fn(),
  signOutDevice: jest.fn(),
  recoveryStatus: jest.fn(async () => ({ optedIn: false })),
  myRecoveries: jest.fn(async () => []),
};
const mockAuthorized = (call: (token: string) => Promise<unknown>) => call('jwt');
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ email: 'priya@example.com', signOut: mockSignOut, authorized: mockAuthorized }),
}));
jest.mock('@/lib/api', () => ({
  get api() {
    return mockApi;
  },
}));
jest.mock('@/lib/device-info', () => ({ deviceInfo: { name: 'Chrome on the web', platform: 'web' } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const devices = [
  { id: 'd1', name: 'Chrome on the web', platform: 'web', createdAt: '2026-10-01T00:00:00Z', lastSeenAt: '2026-10-07T00:00:00Z', current: true },
  { id: 'd2', name: 'Android 15', platform: 'android', createdAt: '2026-10-02T00:00:00Z', lastSeenAt: '2026-10-06T00:00:00Z', current: false },
];

beforeEach(async () => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light');
  mockApi.listDevices.mockResolvedValue(devices);
  mockApi.signOutDevice.mockResolvedValue(undefined);
  mockSignOut.mockResolvedValue(undefined);
  await act(() => useThemeChoice.setState({ mode: 'auto', nightTheme: 'glass-wallet' }));
});

it('shows who is signed in and on which device', async () => {
  await render(<SettingsScreen />);
  expect(screen.getByRole('header', { name: 'Settings' })).toBeOnTheScreen();
  expect(screen.getByText('priya@example.com')).toBeOnTheScreen();
  expect(screen.getAllByText('Chrome on the web').length).toBeGreaterThan(0);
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

it('lists signed-in devices and signs another one out', async () => {
  await render(<SettingsScreen />);
  expect(await screen.findByText('Android 15')).toBeOnTheScreen();
  expect(screen.getByText('This device')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Sign out Chrome on the web' })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Sign out Android 15' }));
  expect(mockApi.signOutDevice).toHaveBeenCalledWith('jwt', 'd2');
  await waitFor(() => expect(screen.queryByText('Android 15')).toBeNull());
});

it('says so when the devices can’t be loaded', async () => {
  mockApi.listDevices.mockRejectedValue(new Error("Can't reach Rahasya. Check your connection and try again."));
  await render(<SettingsScreen />);
  expect(await screen.findByText("Can't reach Rahasya. Check your connection and try again.")).toBeOnTheScreen();
});

it('opens two-step sign-in and changing the master password', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Two-step sign-in' }));
  expect(router.push).toHaveBeenCalledWith('/settings/two-step');
  await fireEvent.press(screen.getByRole('button', { name: 'Change master password' }));
  expect(router.push).toHaveBeenCalledWith('/settings/master-password');
});

it('signs out of this device and returns to the welcome screen', async () => {
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sign out of this device' }));
  expect(mockSignOut).toHaveBeenCalled();
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/welcome'));
});

it('chooses how long the vault stays open while untouched', async () => {
  useAutoLockSetting.setState({ minutes: 5 });
  await render(<SettingsScreen />);
  expect(screen.getByRole('radio', { name: '5 min', checked: true })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('radio', { name: '15 min' }));
  expect(useAutoLockSetting.getState().minutes).toBe(15);
});

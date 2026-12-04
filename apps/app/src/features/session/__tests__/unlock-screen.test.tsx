import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { take } from '@rahasya/motion';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';
import { UnlockFailed } from '../unlock-failed';
import { UnlockScreen } from '../unlock-screen';

const mockUnlock = jest.fn();
const mockFingerprint = jest.fn();
const mockState = { fingerprint: 'off' as string, unlock: mockUnlock, unlockWithFingerprint: mockFingerprint };
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select(mockState),
  session: { getState: () => mockState },
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@rahasya/motion', () => ({ ...jest.requireActual('@rahasya/motion'), take: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

async function tryPassword(password = 'orbit candle mango thunder') {
  await fireEvent.changeText(screen.getByLabelText('Master password'), password);
  await fireEvent.press(screen.getByRole('button', { name: 'Unlock' }));
}

beforeEach(() => {
  mockUnlock.mockResolvedValue(undefined);
  mockState.fingerprint = 'off';
});

it('welcomes back, with no fingerprint button when fingerprint unlock is off', async () => {
  await render(<UnlockScreen />);
  expect(screen.getByText('Welcome back')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Use fingerprint' })).toBeNull();
});

it('asks for the fingerprint straight away when it is allowed, and opens the vault', async () => {
  mockState.fingerprint = 'ready';
  mockFingerprint.mockResolvedValue('unlocked');
  await render(<UnlockScreen />);
  expect(mockFingerprint).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith('/');
});

it('locked while the app was left, waits until it is back in front to ask for the fingerprint', async () => {
  mockState.fingerprint = 'ready';
  mockFingerprint.mockResolvedValue('unlocked');
  const state = jest.replaceProperty(AppState, 'currentState', 'background');
  let changed!: (s: AppStateStatus) => void;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => ((changed = listener), { remove: jest.fn() }));
  await render(<UnlockScreen />);
  expect(mockFingerprint).not.toHaveBeenCalled();
  state.restore();
  await act(async () => changed('active'));
  expect(mockFingerprint).toHaveBeenCalledTimes(1);
  jest.mocked(AppState.addEventListener).mockRestore();
});

it('after a failed fingerprint, offers it again beside the master password', async () => {
  mockState.fingerprint = 'ready';
  mockFingerprint.mockResolvedValue('failed');
  await render(<UnlockScreen />);
  expect(await screen.findByText('Fingerprint not recognised. Try again, or enter your master password.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Use fingerprint' }));
  expect(mockFingerprint).toHaveBeenCalledTimes(2);
});

it('says why the master password is needed after the phone restarted', async () => {
  mockState.fingerprint = 'restarted';
  await render(<UnlockScreen />);
  expect(screen.getByText('Your phone restarted, so enter your master password this time.')).toBeOnTheScreen();
  expect(mockFingerprint).not.toHaveBeenCalled();
});

it('opens the vault with the right master password', async () => {
  await render(<UnlockScreen />);
  await tryPassword();
  expect(mockUnlock).toHaveBeenCalledWith('orbit candle mango thunder');
  expect(router.replace).toHaveBeenCalledWith('/');
});

it('says how many tries are left, and clears the field', async () => {
  mockUnlock.mockRejectedValue(new UnlockFailed(1));
  await render(<UnlockScreen />);
  await tryPassword('wrong password!!');
  // The message follows the wrong-password animation (instant here: tests run with reduced motion).
  expect(await screen.findByText('Incorrect master password, 1 try left')).toBeOnTheScreen();
  expect(screen.getByLabelText('Master password')).toHaveDisplayValue('');
});

it('after the last try, counts down 30 s before unlocking is possible again', async () => {
  jest.useFakeTimers();
  mockUnlock.mockRejectedValue(new UnlockFailed(0, 30_000));
  await render(<UnlockScreen />);
  await tryPassword('wrong password!!');
  await act(() => jest.advanceTimersByTime(300));
  expect(screen.getByText('Too many tries. Try again in 30 s.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Unlock' })).toBeDisabled();

  await act(() => jest.advanceTimersByTime(29_000));
  expect(screen.getByText('Too many tries. Try again in 1 s.')).toBeOnTheScreen();
  await act(() => jest.advanceTimersByTime(1_000));
  await fireEvent.changeText(screen.getByLabelText('Master password'), 'orbit candle mango thunder');
  expect(screen.getByRole('button', { name: 'Unlock' })).toBeEnabled();
  jest.useRealTimers();
});

it('after locking from the vault, says the vault is locked', async () => {
  jest.mocked(take).mockImplementation((key) => (key === 'locked' ? true : undefined) as never);
  await render(<UnlockScreen />);
  expect(await screen.findByText('Locked')).toBeOnTheScreen();
  jest.mocked(take).mockReset();
});

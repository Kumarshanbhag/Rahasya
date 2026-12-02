import { take } from '@rahasya/motion';
import { act, render } from '@testing-library/react-native';
import { router } from 'expo-router';
import { AppState, type AppStateStatus } from 'react-native';
import { markActive, pauseAutoLock, useAutoLock, useAutoLockSetting } from '../auto-lock';

const mockLock = jest.fn();
let mockStatus = 'unlocked';
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ status: mockStatus }),
  session: { getState: () => ({ lock: mockLock }) },
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

let appState: (s: AppStateStatus) => void;
const MINUTE = 60_000;

function Harness() {
  useAutoLock();
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStatus = 'unlocked';
  useAutoLockSetting.setState({ minutes: 5 });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
    appState = handler as (s: AppStateStatus) => void;
    return { remove: jest.fn() } as never;
  });
});
afterEach(() => jest.useRealTimers());

const expectLocked = () => {
  expect(mockLock).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/unlock');
  expect(take('locked')).toBe(true);
};

it('locks after five idle minutes by default', async () => {
  await render(<Harness />);
  await act(() => jest.advanceTimersByTime(4.5 * MINUTE));
  expect(mockLock).not.toHaveBeenCalled();
  await act(() => jest.advanceTimersByTime(MINUTE));
  expectLocked();
});

it('starts the idle time again whenever the user does something', async () => {
  await render(<Harness />);
  await act(() => jest.advanceTimersByTime(4 * MINUTE));
  markActive();
  await act(() => jest.advanceTimersByTime(4 * MINUTE));
  expect(mockLock).not.toHaveBeenCalled();
});

it('follows the time chosen in Settings', async () => {
  useAutoLockSetting.setState({ minutes: 1 });
  await render(<Harness />);
  await act(() => jest.advanceTimersByTime(1.2 * MINUTE));
  expectLocked();
});

it('locks as soon as the app goes to the background or the tab is hidden', async () => {
  await render(<Harness />);
  await act(() => appState('background'));
  expectLocked();
});

it('stays open while a system sheet it opened is showing, such as sharing the recovery kit', async () => {
  await render(<Harness />);
  let close!: () => void;
  const sharing = pauseAutoLock(() => new Promise<void>((resolve) => (close = resolve)));
  await act(() => appState('background'));
  expect(mockLock).not.toHaveBeenCalled();
  await act(async () => {
    close();
    await sharing;
  });
  await act(() => appState('background'));
  expectLocked();
});

it('does nothing while the vault is already locked', async () => {
  mockStatus = 'locked';
  await render(<Harness />);
  await act(() => jest.advanceTimersByTime(10 * MINUTE));
  expect(mockLock).not.toHaveBeenCalled();
});

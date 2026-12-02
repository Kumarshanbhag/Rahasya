import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ChangePasswordScreen } from '../change-password-screen';

const mockChange = jest.fn();
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ email: 'priya@example.com', changeMasterPassword: mockChange }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const CURRENT = 'orbit candle mango thunder';
const NEXT = 'lantern pebble saffron quiet';

async function fill(current: string, next: string, confirm: string) {
  await fireEvent.changeText(screen.getByLabelText('Current master password'), current);
  await fireEvent.changeText(screen.getByLabelText('New master password'), next);
  await fireEvent.changeText(screen.getByLabelText('Confirm new master password'), confirm);
  await fireEvent.press(screen.getByRole('button', { name: 'Change master password' }));
}

beforeEach(() => mockChange.mockResolvedValue(undefined));

it('checks the new password with the same rules as sign-up before changing anything', async () => {
  await render(<ChangePasswordScreen />);
  await fill('', 'abcd', 'abcde');
  expect(screen.getByText('Enter your current master password')).toBeOnTheScreen();
  expect(screen.getByText('Use at least 5 characters')).toBeOnTheScreen();
  expect(screen.getByText("The passwords don't match")).toBeOnTheScreen();
  expect(mockChange).not.toHaveBeenCalled();
});

it('asks for a password different from the current one', async () => {
  await render(<ChangePasswordScreen />);
  await fill(CURRENT, CURRENT, CURRENT);
  expect(screen.getByText('Choose a password different from your current one')).toBeOnTheScreen();
  expect(mockChange).not.toHaveBeenCalled();
});

it('changes it, then explains that other devices were signed out', async () => {
  await render(<ChangePasswordScreen />);
  await fill(CURRENT, NEXT, NEXT);
  expect(mockChange).toHaveBeenCalledWith(CURRENT, NEXT);
  expect(await screen.findByRole('header', { name: 'Master password changed' })).toBeOnTheScreen();
  expect(screen.getByText(/other devices were signed out/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
  expect(router.back).toHaveBeenCalled();
});

it('shows why it failed and lets the person try again', async () => {
  mockChange.mockRejectedValueOnce(new Error('Incorrect master password'));
  await render(<ChangePasswordScreen />);
  await fill('not the password', NEXT, NEXT);
  expect(await screen.findByText('Incorrect master password')).toBeOnTheScreen();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Change master password' })).not.toBeBusy());
});

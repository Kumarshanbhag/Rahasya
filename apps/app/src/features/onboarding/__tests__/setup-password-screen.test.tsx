import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SetupPasswordScreen } from '../setup-password-screen';

const mockSetUp = jest.fn();
jest.mock('@/features/session', () => ({ useSession: (select: (s: object) => unknown) => select({ setUp: mockSetUp }) }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

async function fill(password: string, confirm: string) {
  await fireEvent.changeText(screen.getByLabelText('Master password'), password);
  await fireEvent.changeText(screen.getByLabelText('Confirm master password'), confirm);
  await fireEvent.press(screen.getByRole('button', { name: 'Create vault' }));
}

beforeEach(() => mockSetUp.mockResolvedValue(undefined));

it('refuses a short or easy password and a mismatched confirmation', async () => {
  await render(<SetupPasswordScreen />);
  await fill('password1234', 'password12345');
  expect(screen.getByText('Too easy to guess. Add more words or characters.')).toBeOnTheScreen();
  expect(screen.getByText("The passwords don't match")).toBeOnTheScreen();
  expect(mockSetUp).not.toHaveBeenCalled();
});

it('sets up the vault on this phone, then offers the recovery key', async () => {
  await render(<SetupPasswordScreen />);
  await fill('orbit candle mango thunder', 'orbit candle mango thunder');
  expect(mockSetUp).toHaveBeenCalledWith('orbit candle mango thunder');
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/setup/recovery-key'));
});

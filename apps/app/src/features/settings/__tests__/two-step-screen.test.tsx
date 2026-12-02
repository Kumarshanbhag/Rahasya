import { ApiError } from '@rahasya/api-client';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { copySecret } from '@/lib/clipboard';
import { TwoStepScreen } from '../two-step-screen';

const mockApi = { setupTwoFactor: jest.fn(), verifyTwoFactor: jest.fn() };
const mockAuthorized = (call: (token: string) => Promise<unknown>) => call('jwt');
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ authorized: mockAuthorized }),
}));
jest.mock('@/lib/api', () => ({
  get api() {
    return mockApi;
  },
}));
jest.mock('@/lib/clipboard', () => ({ copySecret: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const SECRET = 'O3YHNFICHPCYIY6WHXYTDKZNXKE6EHLV'; // Made-up two-step secret for tests. nosemgrep

beforeEach(() => {
  mockApi.setupTwoFactor.mockResolvedValue({ secret: SECRET, otpauthUrl: `otpauth://totp/Rahasya?secret=${SECRET}` });
  mockApi.verifyTwoFactor.mockResolvedValue({ enabled: true });
});

it('shows the setup key in groups of four, ready to copy into an authenticator app', async () => {
  await render(<TwoStepScreen />);
  expect(await screen.findByText('O3YH NFIC HPCY IY6W HXYT DKZN XKE6 EHLV')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Copy setup key' }));
  expect(copySecret).toHaveBeenCalledWith(SECRET);
});

it('turns it on once the app’s code is confirmed', async () => {
  await render(<TwoStepScreen />);
  await screen.findByText(/O3YH/);
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123456');
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
  expect(mockApi.verifyTwoFactor).toHaveBeenCalledWith('jwt', '123456');
  expect(await screen.findByRole('header', { name: 'Two-step sign-in is on' })).toBeOnTheScreen();
});

it('asks for all six digits before sending', async () => {
  await render(<TwoStepScreen />);
  await screen.findByText(/O3YH/);
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '123');
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
  expect(screen.getByText('Enter the 6-digit code from your app')).toBeOnTheScreen();
  expect(mockApi.verifyTwoFactor).not.toHaveBeenCalled();
});

it('shows the server’s answer for a wrong code', async () => {
  mockApi.verifyTwoFactor.mockRejectedValueOnce(new ApiError(400, 'Incorrect two-step code'));
  await render(<TwoStepScreen />);
  await screen.findByText(/O3YH/);
  await fireEvent.changeText(screen.getByLabelText('6-digit code'), '000000');
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
  expect(await screen.findByText('Incorrect two-step code')).toBeOnTheScreen();
});

it('says it is already on when the account has it', async () => {
  mockApi.setupTwoFactor.mockRejectedValueOnce(new ApiError(409, 'Two-step sign-in is already on'));
  await render(<TwoStepScreen />);
  expect(await screen.findByRole('header', { name: 'Two-step sign-in is on' })).toBeOnTheScreen();
});

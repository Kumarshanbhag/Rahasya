import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { RecoveryKeyScreen } from '../recovery-key-screen';

const KEY = '7K3Q-M9XA-2B4C-6D8E-FGHJ-KMNP-QRST-VWXY-Z012-3456-789A-BCDE-F012';
const mockMake = jest.fn(async () => KEY);
jest.mock('@/features/session', () => ({
  useSession: (select: (s: object) => unknown) => select({ makeRecoveryKey: mockMake, hasRecoveryKey: false }),
}));
jest.mock('expo-router', () => ({ router: { replace: jest.fn(), back: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

/** Types back whichever two groups the screen asks for, from the key shown. */
async function typeAsked(right: boolean) {
  const groups = KEY.split('-');
  for (const field of screen.getAllByLabelText(/^Group \d+$/)) {
    const at = Number(field.props.accessibilityLabel.replace('Group ', '')) - 1;
    await fireEvent.changeText(field, right ? groups[at]!.toLowerCase() : 'XXXX');
  }
  await fireEvent.press(screen.getByRole('button', { name: 'Check' }));
}

it('can be skipped during setup', async () => {
  await render(<RecoveryKeyScreen during="setup" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Skip for now' }));
  expect(router.replace).toHaveBeenCalledWith('/setup/fingerprint');
  expect(mockMake).not.toHaveBeenCalled();
});

it('shows the key once, then checks two groups typed back before going on', async () => {
  await render(<RecoveryKeyScreen during="setup" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Create recovery key' }));
  expect(await screen.findByText('7K3Q')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'I’ve written it down' }));
  expect(screen.queryByText('7K3Q')).toBeNull();

  await typeAsked(false);
  expect(screen.getByText('That doesn’t match what was shown. Check what you wrote down.')).toBeOnTheScreen();
  expect(router.replace).not.toHaveBeenCalled();

  await typeAsked(true);
  expect(router.replace).toHaveBeenCalledWith('/setup/fingerprint');
});

import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { WelcomeScreen } from '../welcome-screen';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

it('introduces Rahasya to someone opening it for the first time', async () => {
  await render(<WelcomeScreen />);
  expect(screen.getByRole('header', { name: 'Rahasya' })).toBeOnTheScreen();
  expect(screen.getByText(/Kept only on this phone/)).toBeOnTheScreen();
});

it('sets up a new vault', async () => {
  await render(<WelcomeScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Set up new vault' }));
  expect(router.push).toHaveBeenCalledWith('/setup');
});

it('restores a vault from a backup on a new phone', async () => {
  await render(<WelcomeScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Restore from backup' }));
  expect(router.push).toHaveBeenCalledWith('/restore');
});

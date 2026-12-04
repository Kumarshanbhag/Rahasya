import { take } from '@rahasya/motion';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { copySecret } from '@/lib/clipboard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PASSPHRASE_DEFAULTS, PASSWORD_DEFAULTS, useGeneratorChoice } from '../generator-choice';
import { GeneratorScreen } from '../generator-screen';

const mockGenerate = jest.fn();
const mockPhrase = jest.fn();
jest.mock('@rahasya/crypto', () => ({ generatePassword: (o: object) => mockGenerate(o), generatePassphrase: (o: object) => mockPhrase(o) }));
jest.mock('@/lib/clipboard', () => ({ copySecret: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const options = () => mockGenerate.mock.lastCall![0];
let n = 0;

beforeEach(() => {
  jest.clearAllMocks();
  useGeneratorChoice.setState({ mode: 'password', password: PASSWORD_DEFAULTS, passphrase: PASSPHRASE_DEFAULTS });
  n = 0;
  mockGenerate.mockImplementation(() => `Kx9#vT2!mQ7$wR4&z${n++}`);
  mockPhrase.mockImplementation(() => `orbit-candle-mango-thunder-lilac${n++}`);
});

it('shows a strong password straight away: 18 characters, every kind, look-alikes allowed', async () => {
  await render(<GeneratorScreen />);
  expect(options()).toEqual({ length: 18, upper: true, lower: true, digits: true, symbols: true, avoidLookalikes: false });
  expect(screen.getByLabelText('Generated password')).toHaveTextContent('Kx9#vT2!mQ7$wR4&z0');
  expect(screen.getByRole('progressbar', { name: 'Password strength' })).toBeOnTheScreen();
  expect(screen.getByText(/to crack$/)).toBeOnTheScreen();
});

it('makes a new one from the refresh button', async () => {
  await render(<GeneratorScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Generate password' }));
  expect(mockGenerate).toHaveBeenCalledTimes(2);
});

it('makes a new one when a kind of character or the length changes', async () => {
  await render(<GeneratorScreen />);
  await fireEvent(screen.getByRole('switch', { name: 'Symbols' }), 'valueChange', false);
  expect(options()).toMatchObject({ symbols: false });
  await fireEvent(screen.getByRole('switch', { name: 'Avoid look-alikes' }), 'valueChange', true);
  expect(options()).toMatchObject({ avoidLookalikes: true });
  await fireEvent(screen.getByLabelText('Length'), 'valueChange', 32);
  expect(options()).toMatchObject({ length: 32 });
  expect(screen.getByText('32 characters')).toBeOnTheScreen();
});

it('keeps at least one kind of character switched on', async () => {
  await render(<GeneratorScreen />);
  for (const kind of ['Upper case', 'Lower case', 'Digits']) await fireEvent(screen.getByRole('switch', { name: kind }), 'valueChange', false);
  expect(screen.getByRole('switch', { name: 'Symbols' })).toBeDisabled();
});

it('copies the password, or takes it into a new login', async () => {
  await render(<GeneratorScreen />);
  await fireEvent.press(screen.getByRole('button', { name: 'Copy' }));
  expect(copySecret).toHaveBeenCalledWith('Kx9#vT2!mQ7$wR4&z0');
  await fireEvent.press(screen.getByRole('button', { name: 'Use password' }));
  expect(take('generated')).toEqual({ password: 'Kx9#vT2!mQ7$wR4&z0' });
  expect(router.push).toHaveBeenCalledWith('/entry/new');
});

it('makes a passphrase of 5 words, then as many words as chosen, with a number and special character on request', async () => {
  await render(<GeneratorScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Passphrase' }));
  expect(mockPhrase).toHaveBeenLastCalledWith({ words: 5, digit: false, symbol: false });
  expect(screen.getByLabelText('Generated password')).toHaveTextContent(/^orbit-candle-mango-thunder-lilac/);
  expect(screen.queryByText('Length')).toBeNull();

  await fireEvent.press(screen.getByRole('radio', { name: '7' }));
  expect(mockPhrase).toHaveBeenLastCalledWith({ words: 7, digit: false, symbol: false });
  await fireEvent(screen.getByRole('switch', { name: 'Add a number' }), 'valueChange', true);
  await fireEvent(screen.getByLabelText('Add a special character'), 'valueChange', true);
  expect(mockPhrase).toHaveBeenLastCalledWith({ words: 7, digit: true, symbol: true });
});

it('switching back to Password makes a password again', async () => {
  await render(<GeneratorScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Passphrase' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Password' }));
  expect(screen.getByText('Length')).toBeOnTheScreen();
  expect(screen.getByLabelText('Generated password')).toHaveTextContent(/^Kx9#/);
});

it('remembers its settings on this phone for next time, but never the password', async () => {
  await render(<GeneratorScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Passphrase' }));
  await fireEvent(screen.getByRole('switch', { name: 'Add a number' }), 'valueChange', true);
  const stored = JSON.parse((await AsyncStorage.getItem('rahasya-generator'))!).state;
  expect(stored).toEqual({ mode: 'passphrase', password: PASSWORD_DEFAULTS, passphrase: { ...PASSPHRASE_DEFAULTS, digit: true } });
  expect(JSON.stringify(stored)).not.toMatch(/orbit|Kx9/);

  await useGeneratorChoice.persist.rehydrate();
  await render(<GeneratorScreen />);
  expect(mockPhrase).toHaveBeenLastCalledWith({ ...PASSPHRASE_DEFAULTS, digit: true });
});

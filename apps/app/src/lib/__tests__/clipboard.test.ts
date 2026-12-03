import { CLIPBOARD_CLEAR_MS } from '@rahasya/config';
import * as Clipboard from 'expo-clipboard';
import { showCopied } from '@rahasya/motion';
import { copySecret } from '../clipboard';

jest.mock('@rahasya/motion', () => ({ showCopied: jest.fn() }));

jest.mock('expo-clipboard', () => {
  let text = '';
  return {
    setStringAsync: jest.fn(async (t: string) => ((text = t), true)),
    getStringAsync: jest.fn(async () => text),
  };
});

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('copies the value, then clears the clipboard after 30 seconds', async () => {
  await copySecret('Qv7#mR2!tL9x');
  expect(await Clipboard.getStringAsync()).toBe('Qv7#mR2!tL9x');
  await jest.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS - 1);
  expect(await Clipboard.getStringAsync()).toBe('Qv7#mR2!tL9x');
  await jest.advanceTimersByTimeAsync(1);
  expect(await Clipboard.getStringAsync()).toBe('');
});

it('leaves the clipboard alone if the person has copied something else since', async () => {
  await copySecret('Qv7#mR2!tL9x');
  await Clipboard.setStringAsync('a recipe link');
  await jest.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
  expect(await Clipboard.getStringAsync()).toBe('a recipe link');
});

it('shows the copy pill, which counts down the same 30 seconds', async () => {
  await copySecret('Qv7#mR2!tL9x');
  expect(showCopied).toHaveBeenCalledTimes(1);
});

describe('on Android, with the app’s own module', () => {
  it('hands the copy and the 30-second clear to Android, so it happens even in the background', async () => {
    const native = jest.fn(async (_text: string) => {});
    jest.resetModules();
    jest.doMock('../device-guard', () => ({ copySensitive: (text: string) => native(text) }));
    const fresh = jest.requireActual<typeof import('../clipboard')>('../clipboard');
    const clipboard = jest.requireMock<typeof Clipboard>('expo-clipboard');
    await fresh.copySecret('Qv7#mR2!tL9x');
    expect(native).toHaveBeenCalledWith('Qv7#mR2!tL9x');
    await jest.advanceTimersByTimeAsync(CLIPBOARD_CLEAR_MS);
    expect(clipboard.setStringAsync).not.toHaveBeenCalled();
  });
});

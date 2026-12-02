import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { setReducedMotionOverride } from '../clock';
import { dismissToast, MessageHost, showCopied, showToast } from '../messages';
import { CipherText } from '../primitives/cipher-text';
import { Rise } from '../primitives/rise';
import { MASK } from '../timing';

const ACCENT: [string, string] = ['#6B4CFF', '#F472B6'];

beforeEach(() => setReducedMotionOverride(false));
afterEach(() => setReducedMotionOverride(true));

describe('CipherText', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('ends on the real text after scrambling', async () => {
    await render(<CipherText text="Rahasya" mode="decrypt" stepMs={45} />);
    expect(screen.queryByText('Rahasya')).toBeNull();
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText('Rahasya')).toBeOnTheScreen();
  });

  it('hides into one dot per letter', async () => {
    const onDone = jest.fn();
    await render(<CipherText text="hunter2" mode="encrypt" stepMs={28} onDone={onDone} />);
    await act(() => jest.advanceTimersByTime(1000));
    expect(screen.getByText(MASK.repeat(7))).toBeOnTheScreen();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows the end result at once with reduced motion', async () => {
    setReducedMotionOverride(true);
    await render(<CipherText text="Rahasya" mode="decrypt" />);
    expect(screen.getByText('Rahasya')).toBeOnTheScreen();
  });
});

it('Rise shows its content', async () => {
  await render(
    <Rise index={2}>
      <Text>Netflix</Text>
    </Rise>,
  );
  expect(screen.getByText('Netflix')).toBeOnTheScreen();
});

describe('messages', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(async () => {
    await act(() => dismissToast());
    jest.useRealTimers();
  });

  it('the copy pill counts down 30 s, says the clipboard was cleared, then leaves', async () => {
    await render(<MessageHost accent={ACCENT} />);
    await act(() => showCopied());
    expect(screen.getByText('Copied. Clears in 30 s.')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(30_000));
    expect(screen.getByText('Clipboard cleared')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(2_000));
    expect(screen.queryByText('Clipboard cleared')).toBeNull();
  });

  it('a toast can offer Undo, and goes away after its time', async () => {
    const undo = jest.fn();
    await render(<MessageHost accent={ACCENT} />);
    await act(() => showToast('Moved to Trash', { action: { label: 'Undo', onPress: undo }, durationMs: 5000 }));
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Moved to Trash')).toBeNull();

    await act(() => showToast('Saved', { durationMs: 3000 }));
    await act(() => jest.advanceTimersByTime(3000));
    expect(screen.queryByText('Saved')).toBeNull();
  });
});

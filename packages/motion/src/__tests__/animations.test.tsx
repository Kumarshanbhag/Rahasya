import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { changeChips, Reseal } from '../animations/reseal';
import { Seal } from '../animations/seal';
import { Splash } from '../animations/splash';
import { setReducedMotionOverride } from '../clock';

const COLORS = ['#6B4CFF', '#F472B6'];

describe('change chips on an updated entry', () => {
  it('shows each kind of change, at most three, then how many more', () => {
    expect(
      changeChips([
        { label: 'Password', change: 'edited' },
        { label: 'Username', change: 'same' },
        { label: 'PIN', change: 'new' },
      ]),
    ).toEqual(['✎ Password', '+ PIN']);
    expect(
      changeChips([
        { label: 'A', change: 'edited' },
        { label: 'B', change: 'new' },
        { label: 'C', change: 'removed' },
        { label: 'D', change: 'edited' },
        { label: 'E', change: 'edited' },
      ]),
    ).toEqual(['✎ A', '+ B', '− C', '+2 more']);
  });
});

describe('long animations', () => {
  beforeEach(() => {
    setReducedMotionOverride(false);
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
    setReducedMotionOverride(true);
  });

  it('sealing a new entry finishes by itself, and a tap skips it', async () => {
    const onDone = jest.fn();
    await render(
      <Seal name="Netflix" fields={['Name', 'Password']} orb={null} card={<Text>Netflix</Text>} colors={COLORS} background="#000" onDone={onDone} />,
    );
    expect(screen.getByText('Encrypted and sealed')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip animation' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Skip animation' })).toBeNull();
  });

  it('re-sealing an edited entry counts its changes and ends on its own', async () => {
    const onDone = jest.fn();
    await render(
      <Reseal
        name="Netflix"
        version={4}
        changes={[
          { label: 'Password', change: 'edited' },
          { label: 'Notes', change: 'removed' },
          { label: 'Username', change: 'same' },
        ]}
        orb={null}
        card={<Text>Netflix</Text>}
        colors={COLORS}
        background="#000"
        onDone={onDone}
      />,
    );
    expect(screen.getByText('Re-encrypting 2 changes')).toBeOnTheScreen();
    expect(screen.getByText('v4')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTime(5000));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('the splash says the tagline, and is skippable', async () => {
    const onDone = jest.fn();
    await render(<Splash first background="#000" colors={COLORS} keyhole={null} onDone={onDone} />);
    expect(screen.getByText('Decrypted, just for you.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Skip animation' }));
    await act(() => jest.advanceTimersByTime(300));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

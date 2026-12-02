import { themes } from '@rahasya/tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { FieldRow, SegmentedControl, SettingsRow, SettingsSection, ThemeProvider, ThemeSwatch } from '../../index';

const inTheme = (ui: ReactNode) => render(<ThemeProvider theme={themes.daylight}>{ui}</ThemeProvider>);

describe('SegmentedControl', () => {
  const options = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'auto', label: 'Auto' },
  ] as const;

  it('offers each choice as a radio button, with the current one checked', async () => {
    await inTheme(<SegmentedControl label="Appearance" options={options} value="auto" onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Auto', checked: true })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Light', checked: false })).toBeTruthy();
  });

  it('reports the choice pressed', async () => {
    const onChange = jest.fn();
    await inTheme(<SegmentedControl label="Appearance" options={options} value="auto" onChange={onChange} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });
});

describe('ThemeSwatch', () => {
  it('is named after its theme and says whether it is the one in use', async () => {
    const onPress = jest.fn();
    await inTheme(
      <>
        <ThemeSwatch theme={themes['glass-wallet']} selected onPress={onPress} />
        <ThemeSwatch theme={themes.holographic} selected={false} onPress={onPress} />
      </>,
    );
    expect(screen.getByRole('radio', { name: 'Glass wallet', checked: true })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Holographic', checked: false }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('SettingsSection and SettingsRow', () => {
  it('groups rows under a heading; a row with an action is a button showing its detail', async () => {
    const onPress = jest.fn();
    await inTheme(
      <SettingsSection title="Account">
        <SettingsRow label="Two-step sign-in" detail="Off" onPress={onPress} />
        <SettingsRow label="Email">
          <Text>priya@example.com</Text>
        </SettingsRow>
      </SettingsSection>,
    );
    expect(screen.getByRole('header', { name: 'Account' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Two-step sign-in, Off' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Email/ })).toBeNull();
    expect(screen.getByText('priya@example.com')).toBeTruthy();
  });
});

describe('FieldRow', () => {
  it('edits its value and shows what has changed', async () => {
    const onChangeText = jest.fn();
    await inTheme(<FieldRow label="Username" value="priya" state="edited" required onChangeText={onChangeText} />);
    expect(screen.getByText('Edited')).toBeTruthy();
    expect(screen.getByText('Required')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove Username' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Username'), 'priya.s');
    expect(onChangeText).toHaveBeenCalledWith('priya.s');
  });

  it('can be marked for removal and brought back until the entry is saved', async () => {
    const onRemove = jest.fn();
    const onUndo = jest.fn();
    const { rerender } = await inTheme(
      <FieldRow label="Website" value="netflix.com" state="same" onChangeText={jest.fn()} onRemove={onRemove} onUndo={onUndo} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Remove Website' }));
    expect(onRemove).toHaveBeenCalled();
    await rerender(
      <ThemeProvider theme={themes.daylight}>
        <FieldRow label="Website" value="netflix.com" state="removing" onChangeText={jest.fn()} onRemove={onRemove} onUndo={onUndo} />
      </ThemeProvider>,
    );
    expect(screen.getByText('Will be removed')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalled();
  });

  it('tags a field just added', async () => {
    await inTheme(<FieldRow label="PIN" value="" state="new" secret onChangeText={jest.fn()} onRemove={jest.fn()} />);
    expect(screen.getByText('New')).toBeTruthy();
  });
});

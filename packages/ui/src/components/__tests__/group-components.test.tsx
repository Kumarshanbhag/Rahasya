import { themes } from '@rahasya/tokens';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GroupTree, LabelChips, ThemeProvider } from '../../index';

const inTheme = (ui: ReactNode) => render(<ThemeProvider theme={themes.daylight}>{ui}</ThemeProvider>);

const tree = [
  { id: 'home', name: 'Home', count: 0, children: [] },
  {
    id: 'work',
    name: 'Work',
    count: 3,
    children: [{ id: 'banking', name: 'Banking', count: 2, children: [{ id: 'hdfc', name: 'HDFC', count: 1, children: [] }] }],
  },
];

describe('GroupTree', () => {
  it('shows top-level groups with their counts; subgroups open from their parent', async () => {
    await inTheme(<GroupTree groups={tree} onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'Work, 3 entries' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Home, 0 entries' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^Banking/ })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Expand Work' }));
    expect(screen.getByRole('button', { name: 'Banking, 2 entries' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Collapse Work' }));
    expect(screen.queryByRole('button', { name: /^Banking/ })).toBeNull();
  });

  it('opens the way to the chosen group and marks it', async () => {
    await inTheme(<GroupTree groups={tree} selectedId="hdfc" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: 'HDFC, 1 entry', selected: true })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Work, 3 entries', selected: false })).toBeOnTheScreen();
  });

  it('reports the group chosen, and offers editing only when asked to', async () => {
    const onSelect = jest.fn();
    const onEdit = jest.fn();
    const { rerender } = await inTheme(<GroupTree groups={tree} onSelect={onSelect} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Home, 0 entries' }));
    expect(onSelect).toHaveBeenCalledWith('home');
    expect(screen.queryByRole('button', { name: 'Edit Home' })).toBeNull();
    await rerender(
      <ThemeProvider theme={themes.daylight}>
        <GroupTree groups={tree} onSelect={onSelect} onEdit={onEdit} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Edit Home' }));
    expect(onEdit).toHaveBeenCalledWith('home');
  });
});

describe('LabelChips', () => {
  const labels = [
    { id: 'p', name: 'Personal' },
    { id: 's', name: 'Shopping' },
  ];

  it('shows each label as a toggle, with the chosen ones checked', async () => {
    const onToggle = jest.fn();
    await inTheme(<LabelChips labels={labels} selected={['s']} onToggle={onToggle} />);
    expect(screen.getByRole('checkbox', { name: 'Shopping', checked: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Personal', checked: false }));
    expect(onToggle).toHaveBeenCalledWith('p');
  });

  it('offers a new label only when asked to', async () => {
    const onAdd = jest.fn();
    await inTheme(<LabelChips labels={labels} selected={[]} onToggle={() => {}} onAdd={onAdd} />);
    await fireEvent.press(screen.getByRole('button', { name: 'New label' }));
    expect(onAdd).toHaveBeenCalled();
  });
});

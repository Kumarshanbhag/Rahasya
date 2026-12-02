import { keyAction } from '../keys';

it('maps the desktop shortcuts', () => {
  expect(keyAction({ key: 'k', ctrlKey: true }, false)).toBe('search');
  expect(keyAction({ key: 'K', metaKey: true }, false)).toBe('search');
  expect(keyAction({ key: 'ArrowDown' }, false)).toBe('down');
  expect(keyAction({ key: 'ArrowUp' }, false)).toBe('up');
  expect(keyAction({ key: 'Enter' }, false)).toBe('open');
  expect(keyAction({ key: 'c' }, false)).toBe('copy');
  expect(keyAction({ key: 'E' }, false)).toBe('edit');
  expect(keyAction({ key: 'Escape' }, false)).toBe('close');
  expect(keyAction({ key: 'x' }, false)).toBeNull();
});

it('leaves letters, arrows and Enter to the field being typed in; Ctrl K and Esc still work', () => {
  for (const key of ['c', 'e', 'ArrowDown', 'Enter']) expect(keyAction({ key }, true)).toBeNull();
  expect(keyAction({ key: 'k', ctrlKey: true }, true)).toBe('search');
  expect(keyAction({ key: 'Escape' }, true)).toBe('close');
});

it('never takes over the browser’s own shortcuts, such as Ctrl C', () => {
  expect(keyAction({ key: 'c', ctrlKey: true }, false)).toBeNull();
  expect(keyAction({ key: 'e', altKey: true }, false)).toBeNull();
});

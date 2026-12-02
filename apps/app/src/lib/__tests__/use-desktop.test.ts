import { renderHook } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { useDesktop } from '../use-desktop';

let mockWidth = 1440;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));

const layoutAt = async (width: number) => {
  mockWidth = width;
  return (await renderHook(() => useDesktop())).result.current;
};

afterEach(() => {
  Platform.OS = 'android';
});

it('uses the phone layout on phones, whatever their width', async () => {
  expect(await layoutAt(1440)).toBeNull();
});

it('picks the browser layout by window width', async () => {
  Platform.OS = 'web';
  expect(await layoutAt(1440)).toBe('full');
  expect(await layoutAt(1000)).toBe('compact');
  expect(await layoutAt(800)).toBeNull();
});

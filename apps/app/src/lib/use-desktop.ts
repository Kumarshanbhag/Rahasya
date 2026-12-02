import { size } from '@rahasya/tokens';
import { Platform, useWindowDimensions } from 'react-native';

/**
 * Which desktop layout a browser window gets: full (sidebar, list and entry side by side), compact (the sidebar
 * shrinks to icons), or none (the phone layout, also used on every phone).
 */
export function useDesktop(): 'full' | 'compact' | null {
  const { width } = useWindowDimensions();
  if (Platform.OS !== 'web' || width < size.desktopMin) return null;
  return width >= size.desktopFull ? 'full' : 'compact';
}

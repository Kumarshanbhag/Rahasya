import { Platform } from 'react-native';

/**
 * Props that hide a purely decorative graphic from screen readers. React Native's `accessible={false}` means nothing
 * to a browser (react-native-svg would hand it to the <svg> as an invalid attribute), so the web gets aria-hidden.
 */
export const decorative = Platform.OS === 'web' ? ({ 'aria-hidden': true } as const) : ({ accessible: false } as const);

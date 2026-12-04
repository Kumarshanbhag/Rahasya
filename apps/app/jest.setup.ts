// Class names are compiled by Metro at build time; in tests only the theme switch matters.
jest.mock('uniwind', () => ({ Uniwind: { setTheme: jest.fn() } }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
// Animations run on Reanimated's test timers; Worklets has no native module in Jest, so its own mock stands in.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
require('react-native-reanimated').setUpTests();
// Behaviour tests run with reduced motion: every animation jumps to its end after a short fade, so screens can be
// tested on what they do. packages/motion's own tests switch it off to check the movement.
require('@rahasya/motion').setReducedMotionOverride(true);
// Swipe gestures (deleting a row) render without the native gesture system in tests.
require('react-native-gesture-handler/jestSetup');
// The swipe-to-delete wrapper needs real animation-thread callbacks; in tests it simply renders its row (the same
// delete is reachable as a screen-reader action, which is what the tests use).
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => ({ __esModule: true, default: ({ children }: { children: unknown }) => children }));
// Tests run as if the app is in front of the person; tests about the background set it themselves.
Object.defineProperty(require('react-native').AppState, 'currentState', { value: 'active', writable: true, configurable: true });
// Analytics never goes out from tests. track() is a mock that fails the test on anything outside the tracking plan,
// so every screen test also checks what it would send.
jest.mock('@rahasya/analytics', () => {
  const plan = jest.requireActual('@rahasya/analytics/src/events');
  return {
    ...plan,
    startAnalytics: jest.fn(),
    track: jest.fn((name: string, data?: Record<string, unknown>) => {
      const problem = plan.eventProblem(name, data);
      if (problem) throw new Error(`Analytics: ${problem}`);
    }),
  };
});
// Android's calendar is native; tests check what the field asks it for.
jest.mock('@react-native-community/datetimepicker', () => ({ DateTimePickerAndroid: { open: jest.fn(), dismiss: jest.fn() } }));

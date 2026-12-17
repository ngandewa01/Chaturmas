// Reanimated runs on native worklets that Jest cannot load. Tests only need the
// components to render, so the library is replaced with a small synchronous stub.
jest.mock('react-native-reanimated', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const RN = require('react-native');
  const identity = (v: unknown) => v;
  const Animated = {
    View: RN.View,
    Text: RN.Text,
    Image: RN.Image,
    ScrollView: RN.ScrollView,
    createAnimatedComponent: (c: unknown) => c,
  };
  return {
    __esModule: true,
    default: Animated,
    // One object per hook call for the life of the component, like the real thing.
    useSharedValue: (initial: unknown) => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const [sv] = require('react').useState(() => {
        const made = { value: initial, get: () => made.value, set: (v: unknown) => { made.value = v; } };
        return made;
      });
      return sv;
    },
    useAnimatedStyle: () => ({}),
    // Runs the handler's scroll callback synchronously with the native event, as the UI thread would.
    useAnimatedScrollHandler: (handlers: ((e: unknown) => void) | { onScroll?: (e: unknown) => void }) => (event: { nativeEvent?: unknown }) => {
      const run = typeof handlers === 'function' ? handlers : handlers.onScroll;
      run?.(event.nativeEvent ?? event);
    },
    // The gesture-handler ScrollView combines its handlers with this; one handler is passed through.
    useComposedEventHandler: (handlers: unknown[]) => handlers.find(Boolean) ?? (() => {}),
    useAnimatedReaction: () => {},
    withTiming: identity,
    withSpring: (v: unknown, _c?: unknown, cb?: (finished: boolean) => void) => {
      cb?.(true);
      return v;
    },
    withDelay: (_: unknown, v: unknown) => v,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withRepeat: identity,
    interpolate: (x: number) => x,
    Extrapolation: { CLAMP: 'clamp' },
    Easing: { bezier: () => identity },
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    isSharedValue: (v: unknown) => typeof v === 'object' && v !== null && 'value' in v && 'set' in v,
  };
});

// Haptics have no effect in the test environment.
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success' },
}));

// Worklet scheduling runs synchronously in tests.
jest.mock('react-native-worklets', () => ({
  scheduleOnRN: (fn: (...args: unknown[]) => void, ...args: unknown[]) => fn(...args),
}));

// Skia needs its native module. Unit tests run the layered curl, as on web or any device without Skia.
jest.mock('@shopify/react-native-skia', () => {
  throw new Error('Skia is not available in unit tests');
});

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

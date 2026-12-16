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
    useSharedValue: (initial: unknown) => {
      const sv = { value: initial, get: () => sv.value, set: (v: unknown) => { sv.value = v; } };
      return sv;
    },
    useAnimatedStyle: () => ({}),
    useAnimatedScrollHandler: () => () => {},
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

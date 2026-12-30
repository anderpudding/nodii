import { beforeEach, vi } from 'vitest';
vi.mock('@sentry/react-native', () => ({ captureException: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => {
  const values = new Map<string, string>();
  return {
    default: {
      getItem: vi.fn(async (key: string) => values.get(key) ?? null),
      setItem: vi.fn(async (key: string, value: string) => {
        values.set(key, value);
      }),
      removeItem: vi.fn(async (key: string) => {
        values.delete(key);
      }),
    },
  };
});

vi.mock('expo-localization', () => ({ getLocales: vi.fn(() => [{ languageTag: 'ko-KR' }]) }));
import { setLocale, setPseudoLocale } from '@nodii/i18n';
beforeEach(() => {
  setLocale('ko');
  setPseudoLocale(false);
});

/**
 * 웹(jsdom) 테스트에는 네이티브 제스처·애니메이션 엔진이 없으므로 Jest 설정(jest.setup.cjs)처럼
 * 가벼운 대역으로 바꾼다. 실제 라이브러리를 불러오면 react-native 원본(Flow 문법)을 읽다가 실패한다.
 */
function chain(): unknown {
  // Gesture.Pan().onUpdate(...).onEnd(...)처럼 어떤 메서드를 이어 불러도 자기 자신을 돌려준다.
  const target = () => proxy;
  const proxy: unknown = new Proxy(target, { get: () => () => proxy, apply: () => proxy });
  return proxy;
}
vi.mock('react-native-gesture-handler', async () => {
  const { View } = await import('react-native');
  return {
    Gesture: new Proxy({}, { get: () => () => chain() }),
    GestureDetector: ({ children }: { children: unknown }) => children,
    GestureHandlerRootView: View,
  };
});
vi.mock('react-native-reanimated', async () => {
  const { ScrollView, Text, View } = await import('react-native');
  const identity = <T>(value: T) => value;
  return {
    default: { View, Text, ScrollView, createAnimatedComponent: identity },
    useSharedValue: <T>(initial: T) => {
      let value = initial;
      return {
        get: () => value,
        set: (next: T) => {
          value = next;
        },
      };
    },
    useAnimatedStyle: () => ({}),
    useAnimatedReaction: () => {},
    withSpring: identity,
    withTiming: identity,
    Easing: { out: identity, cubic: identity, bezier: () => identity },
  };
});
vi.mock('react-native-worklets', () => ({
  scheduleOnRN: (callback: (...args: unknown[]) => void, ...args: unknown[]) => callback(...args),
}));
vi.mock('expo-haptics', () => ({
  impactAsync: vi.fn(async () => {}),
  selectionAsync: vi.fn(async () => {}),
  notificationAsync: vi.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Soft: 'soft', Rigid: 'rigid' },
  NotificationFeedbackType: { Error: 'error', Warning: 'warning', Success: 'success' },
}));
vi.mock('expo-glass-effect', async () => {
  const { View } = await import('react-native');
  return { GlassView: View, isLiquidGlassAvailable: () => false };
});

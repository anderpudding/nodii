import { useLargeEnglishText } from '../../lib/use-large-english-text';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet } from 'react-native';
import { Text } from './Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getLocale, t } from '@nodii/i18n';
import { useLocale } from '../../lib/use-locale';
import { metrics as m, useReducedMotion, useTheme } from '../../lib/theme';
import { project, rubberband, springPhysics, springs } from '../../lib/motion';
import {
  enqueueToast,
  expireToasts,
  undoLifetime,
  visibleToast,
  type ToastEntry,
} from './undo-queue';

type ShowToast = (message: ToastEntry['text'], undo?: () => Promise<void>) => void;
const ToastContext = createContext<ShowToast>(() => {});
const ToastViewContext = createContext<{
  entries: ToastEntry[];
  bottom: number;
  dismiss(id: number): void;
  restore(id: number): void;
  registerPortal(id: symbol, mounted: boolean): void;
  activePortal?: symbol;
  setBottom(value: number): void;
  clear(): void;
}>({
  entries: [],
  bottom: 0,
  dismiss: () => {},
  restore: () => {},
  registerPortal: () => {},
  setBottom: () => {},
  clear: () => {},
});
/** TODO-04/NFR-12: 행이 목록에서 사라져도 각각의 복원 작업은 Provider에 살아 있다. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ToastEntry[]>([]);
  const [portals, setPortals] = useState<symbol[]>([]);
  const [bottom, setBottom] = useState(0);
  const nextId = useRef(0);
  const restoring = useRef(new Set<number>());
  const show = useCallback<ShowToast>((text, undo) => {
    const now = Date.now();
    const entry: ToastEntry = { id: ++nextId.current, text, expiresAt: now + undoLifetime, undo };
    setEntries((previous) => enqueueToast(previous, entry, now));
  }, []);
  const dismiss = useCallback(
    (id: number) => setEntries((previous) => previous.filter((entry) => entry.id !== id)),
    [],
  );
  const clear = useCallback(() => setEntries([]), []);
  const registerPortal = useCallback(
    (id: symbol, mounted: boolean) =>
      setPortals((current) =>
        mounted
          ? [...current.filter((entry) => entry !== id), id]
          : current.filter((entry) => entry !== id),
      ),
    [],
  );
  useEffect(() => {
    const next = Math.min(
      ...entries.filter((entry) => !entry.busy).map((entry) => entry.expiresAt),
    );
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => setEntries((previous) => expireToasts(previous, Date.now())),
      Math.max(0, next - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [entries]);
  async function restore(id: number) {
    const entry = entries.find((item) => item.id === id);
    if (!entry?.undo || restoring.current.has(id) || entry.expiresAt <= Date.now()) return;
    restoring.current.add(id);
    setEntries((previous) =>
      previous.map((item) => (item.id === id ? { ...item, busy: true } : item)),
    );
    try {
      await entry.undo();
      dismiss(id);
    } catch {
      // 기존 훅은 데이터 롤백을 맡고, 여기서는 실패 안내와 다시 시도할 [실행 취소]를 한 토스트로 보여 준다.
      setEntries((previous) => [
        ...previous.filter((item) => item.id !== id && item.busy),
        {
          ...entry,
          text: () => t('todo.undo.failed'),
          busy: false,
          expiresAt: Date.now() + undoLifetime,
        },
      ]);
    } finally {
      restoring.current.delete(id);
    }
  }
  return (
    <ToastContext.Provider value={show}>
      <ToastViewContext.Provider
        value={{
          entries,
          bottom,
          dismiss,
          restore: (id) => void restore(id),
          registerPortal,
          activePortal: portals[portals.length - 1],
          setBottom,
          clear,
        }}
      >
        {children}
        {portals.length === 0 && <ToastView />}
      </ToastViewContext.Provider>
    </ToastContext.Provider>
  );
}
/** MOB-04: 고정 추가 바 높이만큼 올리고 사용자 화면을 떠나면 작업 안내를 정리한다. */
export function ToastInset({ bottom }: { bottom: number }) {
  const { setBottom, clear } = useContext(ToastViewContext);
  useEffect(() => {
    setBottom(bottom);
    return () => {
      setBottom(0);
      clear();
    };
  }, [bottom, setBottom, clear]);
  return null;
}
/** 네이티브 Modal은 별도 창이므로 같은 토스트를 그 창 안에 한 번만 그린다. */
export function ToastPortal({ bottom = 0 }: { bottom?: number } = {}) {
  const { registerPortal, activePortal } = useContext(ToastViewContext);
  const [id] = useState(() => Symbol('toast-portal'));
  useLayoutEffect(() => {
    registerPortal(id, true);
    return () => registerPortal(id, false);
  }, [registerPortal, id]);
  return activePortal === id ? <ToastView portal portalBottom={bottom} /> : null;
}
function ToastView({
  portal = false,
  portalBottom = 0,
}: {
  portal?: boolean;
  portalBottom?: number;
}) {
  useLocale();
  const { entries, bottom, dismiss, restore } = useContext(ToastViewContext);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [keyboardHeight, setKeyboardHeight] = useState(() => Keyboard.metrics?.()?.height ?? 0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setKeyboardHeight(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const current = visibleToast(entries);
  return current ? (
    <ScrollView
      style={[
        styles.stack,
        {
          bottom:
            (portal
              ? Math.max(portalBottom, insets.bottom, keyboardHeight)
              : Math.max(bottom, insets.bottom, keyboardHeight)) +
            m.toastInset -
            shadowRoom.bottom,
        },
      ]}
      contentContainerStyle={styles.stackContent}
      keyboardShouldPersistTaps="always"
    >
      {[current].map((entry) => (
        <ToastFrame key={entry.id} id={entry.id} onSwipeAway={entry.busy ? undefined : dismiss}>
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[styles.text, { color: colors.bg }]}
          >
            {typeof entry.text === 'function' ? entry.text() : entry.text}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(entry.undo ? 'todo.undo' : 'common.dismiss')}
            accessibilityState={{ disabled: !!entry.busy, busy: !!entry.busy }}
            disabled={entry.busy}
            onPress={() => (entry.undo ? restore(entry.id) : dismiss(entry.id))}
            style={({ pressed }) => [
              styles.action,
              getLocale() === 'en' && { maxWidth: '50%', flexShrink: 1 },
              {
                opacity: pressed || entry.busy ? m.pressedOpacity : 1,
              },
            ]}
          >
            <Text
              numberOfLines={getLocale() === 'en' ? 1 : undefined}
              adjustsFontSizeToFit={getLocale() === 'en'}
              style={[styles.actionText, { color: entry.undo ? colors.toastAction : colors.bg }]}
            >
              {t(entry.undo ? 'todo.undo' : 'common.dismiss')}
            </Text>
          </Pressable>
        </ToastFrame>
      ))}
    </ScrollView>
  ) : null;
}
/**
 * 모션 감소에서는 즉시, 그 외에는 스프링으로 토스트를 올린다.
 * 토스트가 화면을 가리지 않게 아래로 밀면 닫는다(실행 취소 없이 닫기와 같다).
 * 끄는 동안 손가락을 1:1로 따라오고, 놓은 속도로 멈출 곳을 내다봐 절반을 넘으면 내보낸다.
 * 네이티브 제스처라 모달 창 안(시트의 토스트)에서도 끊기지 않는다.
 */
function ToastFrame({
  children,
  id,
  onSwipeAway,
}: {
  children: ReactNode;
  id: number;
  onSwipeAway?(id: number): void;
}) {
  const enlargedEnglish = useLargeEnglishText();
  const { colors, shadows } = useTheme();
  const reduced = useReducedMotion();
  const progress = useSharedValue(1);
  const drag = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(withSpring(1, { ...springPhysics(springs.default), overshootClamping: true }));
  }, [progress, reduced]);
  const away = m.height.button + m.toastInset * 2 + shadowRoom.bottom;
  function swipeAway() {
    onSwipeAway?.(id);
  }
  /** 내보내는 스프링과 같은 길이 뒤에 닫는다(끝 콜백이 기기에서 오지 않는 경우가 있었다). */
  function swipeAwayLater() {
    setTimeout(swipeAway, m.motion.menu);
  }
  const pan = Gesture.Pan()
    .enabled(!!onSwipeAway)
    .activeOffsetY([-m.space.sm, m.space.sm])
    .failOffsetX([-m.space.lg, m.space.lg])
    .onUpdate((event) => {
      const dy = event.translationY;
      // 위로는 갈 곳이 없으니 고무줄처럼 조금만 따라온다.
      drag.set(dy >= 0 ? dy : rubberband(dy, m.height.button));
    })
    .onEnd((event) => {
      const landing = event.translationY + project(event.velocityY);
      if (landing > m.height.button / 2 && event.translationY > 0) {
        if (reduced) {
          scheduleOnRN(swipeAway);
          return;
        }
        drag.set(
          withSpring(away, {
            ...springPhysics(springs.default),
            velocity: event.velocityY,
            overshootClamping: true,
          }),
        );
        scheduleOnRN(swipeAwayLater);
      } else
        drag.set(withSpring(0, { ...springPhysics(springs.momentum), velocity: event.velocityY }));
    });
  const motion = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * m.toastInset + drag.get() }],
  }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        testID="toast"
        style={[
          styles.toast,
          enlargedEnglish && { borderRadius: m.radius.card },
          { backgroundColor: colors.ink, boxShadow: shadows.toast },
          motion,
        ]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
/** 실패 안내와 실행 취소는 같은 카탈로그/표시 경로를 사용한다. */
export function useToast() {
  return useContext(ToastContext);
}
// 스크롤 영역은 자기 경계 밖을 잘라 내므로, 그림자가 들어갈 여백을 영역 안에 둔다.
// 여백이 없으면 잘린 그림자가 토스트 뒤에 회색 사각형으로 보인다.
const shadowRoom = { top: m.space.lg, bottom: m.space.lg * 2 };
const styles = StyleSheet.create({
  stack: {
    position: 'absolute',
    left: 0,
    right: 0,
    maxHeight: '40%',
    // 그림자 여백은 아래 화면의 터치를 막지 않는다.
    pointerEvents: 'box-none',
  },
  stackContent: {
    gap: m.space.sm,
    paddingHorizontal: m.space.lg,
    paddingTop: shadowRoom.top,
    paddingBottom: shadowRoom.bottom,
    pointerEvents: 'box-none',
  },
  toast: {
    minHeight: m.height.button,
    paddingHorizontal: m.space.lg,
    paddingVertical: m.space.xs,
    borderRadius: m.radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.sm,
  },
  text: {
    flex: 1,
    fontFamily: m.fontMedium,
    fontSize: m.type.supporting,
    lineHeight: m.type.supporting * m.lineHeight.body,
  },
  action: {
    minHeight: m.height.touch,
    minWidth: m.height.touch,
    justifyContent: 'center',
    borderWidth: 0,
    borderRadius: m.radius.mark,
    paddingHorizontal: m.space.xs,
  },
  actionText: { fontFamily: m.fontExtraBold, fontSize: m.type.button },
});

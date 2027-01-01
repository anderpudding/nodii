import { getLocale } from '@nodii/i18n';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { metrics as m, useReducedMotion, useTheme } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { project, rubberband, springPhysics, springs } from '../../../lib/motion';
import { createRowCoordinator, swipeOutcome, swipeRules } from './swipe';
import { ActionIcon } from '../ActionIcon';

export interface RowAction {
  id: string;
  label: string;
  visualLabel?: string;
  background: string;
  color: string;
  run(): void;
}
const SwipeContext = createContext<{
  coordinator: ReturnType<typeof createRowCoordinator>;
  scroll: ReturnType<typeof Gesture.Native>;
} | null>(null);
/** 가상화된 목록에서도 열린 행은 하나만 유지한다 (MOB-01). */
export function SwipeRows({ children }: { children: ReactNode }) {
  const coordinator = useMemo(() => createRowCoordinator(), []);
  const scroll = useMemo(() => Gesture.Native(), []);
  return (
    <SwipeContext.Provider value={{ coordinator, scroll }}>
      <GestureDetector gesture={scroll}>{children}</GestureDetector>
    </SwipeContext.Provider>
  );
}
/** 향후 루틴/목표도 같은 거리 판정과 스크롤 양보 규칙을 사용한다. */
export function SwipeableRow({
  id,
  disabled,
  leading,
  trailing,
  onMenu,
  onUnavailableSwipe,
  onReorder,
  onDragChange,
  holdMenu = true,
  children,
}: {
  id: string;
  disabled: boolean;
  leading?: RowAction;
  trailing: RowAction[];
  onMenu(): void;
  onUnavailableSwipe?(): void;
  onReorder?(distance: number): void;
  /** 가상화 목록이 끄는 행의 셀을 다른 셀 위로 올릴 수 있게 알린다. */
  onDragChange?(dragging: boolean): void;
  /** false면 길게 눌렀다 떼도 메뉴를 열지 않는다. 끌어서 순서 바꾸기와 헷갈리지 않게 할 때 쓴다. */
  holdMenu?: boolean;
  children: ReactNode;
}) {
  const context = useContext(SwipeContext);
  const coordinator = context?.coordinator;
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const offset = useSharedValue(0);
  const start = useSharedValue(0);
  const width = useSharedValue(0);
  const scale = useSharedValue(1);
  const vertical = useSharedValue(0);
  /** 놓으면 실행될 쪽: 1 왼쪽 동작, -1 오른쪽 끝 동작, 0 없음. 바뀌는 순간 한 번 진동한다. */
  const armed = useSharedValue(0);
  const [dragging, setDraggingState] = useState(false);
  const setDragging = useCallback(
    (value: boolean) => {
      setDraggingState(value);
      onDragChange?.(value);
    },
    [onDragChange],
  );
  const [opened, setOpened] = useState(false);
  const actionWidth = m.height.chip * 2;
  const railWidth = trailing.length * actionWidth;
  const hasLeading = leading !== undefined;
  const spring = springPhysics(springs.default);
  /** 손가락 속도(px/s)를 이어받아 끊김 없이 자리를 잡는다. 모션 감소에서는 바로 놓는다. */
  const settleTo = (value: number, velocity = 0) => {
    'worklet';
    return reduced
      ? withTiming(value, { duration: 0 })
      : withSpring(value, { ...spring, velocity });
  };
  const close = useCallback(() => {
    offset.set(
      reduced ? withTiming(0, { duration: 0 }) : withSpring(0, springPhysics(springs.default)),
    );
    setOpened(false);
  }, [offset, reduced]);
  useEffect(() => () => coordinator?.release(id), [coordinator, id]);
  useEffect(() => {
    if (disabled) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 네이티브 제스처를 잠글 때 열린 칸과 접근성 상태도 함께 닫는다.
      close();
      coordinator?.release(id);
    }
  }, [disabled, close, coordinator, id]);
  function activate() {
    coordinator?.activate(id, close);
  }
  function settle(outcome: ReturnType<typeof swipeOutcome>) {
    setOpened(outcome === 'open');
    if (outcome === 'leading') leading?.run();
    if (outcome === 'trailing') trailing[trailing.length - 1]?.run();
    if (outcome !== 'open') coordinator?.release(id);
  }
  function feedback() {
    // 진동 불가/시뮬레이터에서도 메뉴는 계속 쓸 수 있다. 데이터 쓰기 오류와 별개다.
    haptics.light();
  }
  function dropped() {
    haptics.rigid();
  }
  const pan = Gesture.Pan()
    .withTestId(`swipe-${id}`)
    .enabled(!disabled)
    .activeOffsetX([-swipeRules.horizontalActivation, swipeRules.horizontalActivation])
    .failOffsetY([-swipeRules.verticalFailure, swipeRules.verticalFailure])
    .onStart(() => {
      start.set(offset.get());
      scheduleOnRN(activate);
    })
    .onUpdate((event) => {
      const raw = start.get() + event.translationX;
      // 동작이 없는 방향은 딱 막지 않고 고무줄처럼 저항해 "더 없음"을 알린다.
      const next =
        raw > 0 && !hasLeading
          ? rubberband(raw, actionWidth)
          : raw < 0 && railWidth === 0
            ? rubberband(raw, actionWidth)
            : Math.max(-width.get(), Math.min(hasLeading ? width.get() : 0, raw));
      offset.set(next);
      const outcome = swipeOutcome(next, width.get(), railWidth);
      const nextArmed =
        outcome === 'leading' && hasLeading ? 1 : outcome === 'trailing' && railWidth > 0 ? -1 : 0;
      if (nextArmed !== armed.get()) {
        armed.set(nextArmed);
        if (nextArmed !== 0) scheduleOnRN(feedback);
      }
    })
    .onEnd((event) => {
      armed.set(0);
      if (railWidth === 0 && event.translationX < -swipeRules.horizontalActivation) {
        offset.set(settleTo(0, event.velocityX));
        if (onUnavailableSwipe) scheduleOnRN(onUnavailableSwipe);
        return;
      }
      // 빠른 밀기는 update 없이 끝날 수 있으므로 최종 네이티브 이동 거리로 판정한다.
      const distance = Math.min(hasLeading ? width.get() : 0, start.get() + event.translationX);
      let result = swipeOutcome(distance, width.get(), railWidth);
      // 실행(완료·삭제)은 거리로만 정한다(MOB-01). 칸을 열지 닫을지는 던진 방향으로 멈출 곳을 내다봐 정한다.
      if ((result === 'open' || result === 'close') && railWidth > 0 && distance <= 0) {
        const landing = distance + project(event.velocityX);
        result = landing <= -railWidth / 2 ? 'open' : 'close';
      }
      offset.set(settleTo(result === 'open' ? -railWidth : 0, event.velocityX));
      scheduleOnRN(settle, result);
    })
    .onFinalize((_event, success) => {
      if (!success) {
        armed.set(0);
        offset.set(settleTo(0));
        scheduleOnRN(close);
      }
    });
  const longPress = Gesture.LongPress()
    .withTestId(`hold-${id}`)
    .enabled(!disabled && holdMenu)
    .minDuration(swipeRules.longPressMs)
    .maxDistance(swipeRules.verticalFailure)
    .onStart(() => {
      scale.set(settleTo(reduced ? 1 : m.longPressScale));
      scheduleOnRN(activate);
      scheduleOnRN(feedback);
    })
    .onEnd((_event, success) => {
      if (success) scheduleOnRN(onMenu);
    })
    .onFinalize(() => {
      scale.set(settleTo(1));
      scheduleOnRN(close);
    });
  const reorder = Gesture.Pan()
    .withTestId(`reorder-${id}`)
    .enabled(!disabled && !!onReorder)
    .activateAfterLongPress(swipeRules.longPressMs)
    .onStart(() => {
      scheduleOnRN(activate);
      scheduleOnRN(feedback);
      scheduleOnRN(setDragging, true);
      scale.set(settleTo(reduced ? 1 : m.longPressScale));
    })
    .onUpdate((event) => {
      vertical.set(event.translationY);
    })
    .onEnd((event) => {
      if (Math.abs(event.translationY) < m.space.md) {
        if (holdMenu) scheduleOnRN(onMenu);
      } else if (onReorder) {
        scheduleOnRN(dropped);
        scheduleOnRN(onReorder, event.translationY);
      }
    })
    .onFinalize(() => {
      vertical.set(0);
      scale.set(settleTo(1));
      scheduleOnRN(setDragging, false);
    });
  if (context) {
    pan.simultaneousWithExternalGesture(context.scroll);
    longPress.simultaneousWithExternalGesture(context.scroll);
    if (onReorder) reorder.blocksExternalGesture(context.scroll);
  }
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: offset.get() },
      { translateY: vertical.get() },
      { scale: scale.get() },
    ],
  }));
  const leadingStyle = useAnimatedStyle(() => ({ opacity: offset.get() > 0 ? 1 : 0 }));
  // 실행 선을 넘으면 아이콘이 손가락 쪽으로 커져 "놓으면 실행"을 미리 보여 준다.
  const leadingContentStyle = useAnimatedStyle(() => ({
    transform: [{ scale: settleTo(armed.get() === 1 ? 1.15 : 1) }],
  }));
  const trailingStyle = useAnimatedStyle(() => ({ opacity: offset.get() < 0 ? 1 : 0 }));
  return (
    <View
      testID={`swipe-layout-${id}`}
      style={[styles.clip, dragging && { overflow: 'visible', zIndex: 1 }]}
      onLayout={(event) => {
        width.set(event.nativeEvent.layout.width);
      }}
    >
      {leading && (
        <Animated.View
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.leading, leadingStyle, { backgroundColor: leading.background }]}
        >
          <Animated.View
            style={[styles.leadingContent, { width: actionWidth }, leadingContentStyle]}
          >
            <ActionIcon action={leading.id} color={leading.color} />
            <Text
              numberOfLines={getLocale() === 'en' ? 1 : undefined}
              adjustsFontSizeToFit={getLocale() === 'en'}
              style={[styles.label, { color: leading.color }]}
            >
              {leading.visualLabel ?? leading.label}
            </Text>
          </Animated.View>
        </Animated.View>
      )}
      <Animated.View
        accessibilityElementsHidden={disabled || !opened}
        importantForAccessibility={!disabled && opened ? 'auto' : 'no-hide-descendants'}
        pointerEvents={!disabled && opened ? 'auto' : 'none'}
        style={[styles.trailing, trailingStyle]}
      >
        {trailing.map((action) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            disabled={disabled}
            onPress={() => {
              close();
              coordinator?.release(id);
              action.run();
            }}
            style={({ pressed }) => [
              styles.cell,
              {
                width: actionWidth,
                backgroundColor: action.background,
                opacity: pressed ? m.pressedOpacity : 1,
              },
            ]}
          >
            <ActionIcon action={action.id} color={action.color} />
            <Text
              numberOfLines={getLocale() === 'en' ? 1 : undefined}
              adjustsFontSizeToFit={getLocale() === 'en'}
              style={[styles.label, { color: action.color }]}
            >
              {action.visualLabel ?? action.label}
            </Text>
          </Pressable>
        ))}
      </Animated.View>
      <GestureDetector gesture={Gesture.Race(pan, onReorder ? reorder : longPress)}>
        <Animated.View style={[{ backgroundColor: colors.bg }, animatedStyle]}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
const styles = StyleSheet.create({
  clip: { overflow: 'hidden', borderRadius: m.radius.field },
  leading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  leadingContent: { alignItems: 'center', justifyContent: 'center', gap: m.space.xs },
  trailing: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row' },
  cell: {
    minHeight: m.height.field,
    justifyContent: 'center',
    alignItems: 'center',
    gap: m.space.xs,
  },
  label: { fontFamily: m.fontExtraBold, fontSize: m.type.button },
});

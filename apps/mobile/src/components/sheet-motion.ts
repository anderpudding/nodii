import { useCallback, useEffect, useRef, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { metrics as m, useReducedMotion } from '../../lib/theme';
import { gestureHysteresis, project, rubberband, springPhysics, springs } from '../../lib/motion';
import { useSheetBackdrop } from './sheet-backdrop';

/** HIG Sheets: 화면 높이의 이 비율을 넘는 시트는 large 높이로 보고 뒤 화면을 밀어 넣는다. */
const largeRatio = 0.75;

/**
 * MOB-04: 시트는 아래에서 올라오고 내려가되, 뒤의 반투명 배경은 제자리에서 흐려지며 사라진다.
 * 네이티브 Modal을 'slide'로 두면 배경까지 같이 내려가므로 Modal은 'fade'로 두고 시트만 직접 움직인다.
 * 부모가 시트를 바로 내리면(메뉴 항목 실행 등) Modal의 fade가 대신 처리한다.
 *
 * Apple 모션 규칙: 모든 값은 UI 스레드의 공유 값이라 손가락을 1:1로 따라오고,
 * 등장·퇴장은 스프링이라 언제든 다시 잡을 수 있다(interruptible).
 * 높이는 내용에 맞추고(fit) 화면을 거의 채우면 large로 보고 뒤 화면을 밀어 넣는다(iOS 페이지 시트).
 */
export function useSheetMotion() {
  const reduced = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();
  const progress = useSharedValue(0);
  /** 손가락으로 끌어 내린 거리(px). 위로 끌면 고무줄처럼 조금만 따라온다. */
  const drag = useSharedValue(0);
  const sheetHeight = useSharedValue(0);
  const large = useSharedValue(false);
  const [measured, setMeasured] = useState(0);
  const backdrop = useSheetBackdrop();
  const mounted = useRef(true);
  const leaving = useRef(false);
  const entered = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const enter = useCallback(() => {
    drag.set(0);
    progress.set(withSpring(1, { ...springPhysics(springs.default), overshootClamping: true }));
  }, [progress, drag]);
  useEffect(() => {
    if (reduced) {
      progress.set(1);
      return;
    }
    if (entered.current) return;
    entered.current = true;
    progress.set(0);
    enter();
  }, [reduced, progress, enter]);
  // large 시트가 열려 있는 만큼 뒤 화면이 들어간다. 끌어 내리면 같이 돌아 나온다.
  useAnimatedReaction(
    () => {
      if (!large.get()) return 0;
      const h = Math.max(sheetHeight.get(), 1);
      return progress.get() * (1 - Math.min(Math.max(drag.get(), 0) / h, 1));
    },
    (value) => {
      backdrop?.set(value);
    },
  );
  useEffect(() => () => backdrop?.set(withTiming(0, { duration: m.motion.state })), [backdrop]);
  /**
   * 사용자가 닫을 때: 시트를 내리고 배경을 흐린 뒤 닫는다. 부모가 닫지 않으면(확인 창 등) 다시 올린다.
   * `velocity`(px/s)는 손잡이를 놓은 속도로, 끌던 움직임이 끊기지 않고 이어지게 한다.
   * 애니메이션 끝 콜백 대신 같은 길이의 타이머로 넘긴다(기기에서 콜백이 늦거나 오지 않는 경우가 있었다).
   */
  const leave = useCallback(
    (then: () => void, velocity?: number) => {
      if (leaving.current) return;
      if (reduced) {
        then();
        return;
      }
      leaving.current = true;
      progress.set(withTiming(0, { duration: m.motion.toast, easing: Easing.out(Easing.cubic) }));
      if (velocity !== undefined)
        drag.set(
          withSpring(Math.max(measured, m.height.button), {
            ...springPhysics(springs.default),
            velocity,
            overshootClamping: true,
          }),
        );
      setTimeout(() => {
        then();
        setTimeout(() => {
          if (!mounted.current) return;
          leaving.current = false;
          enter();
        }, m.motion.state);
      }, m.motion.toast);
    },
    [reduced, progress, drag, measured, enter],
  );
  const scrimStyle = useAnimatedStyle(() => {
    const h = Math.max(sheetHeight.get(), 1);
    return { opacity: progress.get() * (1 - Math.min(Math.max(drag.get(), 0) / h, 1)) };
  });
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * windowHeight + drag.get() }],
  }));
  return {
    leave,
    reduced,
    drag,
    sheetHeight,
    measured,
    onSheetLayout: (event: LayoutChangeEvent) => {
      const h = event.nativeEvent.layout.height;
      sheetHeight.set(h);
      large.set(h >= windowHeight * largeRatio);
      setMeasured(h);
    },
    scrimStyle,
    sheetStyle,
  };
}

/**
 * HIG Sheets "Support swiping to dismiss": 손잡이·머리줄을 끌면 시트가 손가락을 따라오고,
 * 놓은 속도로 멈출 자리를 내다봐(momentum projection) 절반을 넘으면 닫고 아니면 스프링으로 돌아간다.
 * `slide`가 false면(닫기 전 확인 창을 띄우는 편집 시트) 닫기 요청만 넘기고 시트는 제자리로 돌린다.
 * 네이티브 제스처라 모달 창 안에서도 끊기지 않는다(모달 내용은 GestureHandlerRootView로 감싼다).
 */
export function useSheetDrag(
  motion: ReturnType<typeof useSheetMotion>,
  onDismiss: () => void,
  slide = true,
) {
  const { drag, sheetHeight, measured, leave, reduced } = motion;
  const settle = (velocity: number) => {
    drag.set(
      reduced
        ? withTiming(0, { duration: 0 })
        : withSpring(0, { ...springPhysics(springs.sheet), velocity }),
    );
  };
  const release = (distance: number, velocity: number) => {
    const height = measured || m.height.button * 4;
    const landing = distance + project(velocity);
    if (landing > height / 2 && distance > 0) {
      if (slide) leave(onDismiss, Math.max(velocity, 0));
      else {
        settle(velocity);
        onDismiss();
      }
    } else settle(velocity);
  };
  return Gesture.Pan()
    .activeOffsetY([-gestureHysteresis, gestureHysteresis])
    .failOffsetX([-gestureHysteresis * 2, gestureHysteresis * 2])
    .onUpdate((event) => {
      const dy = event.translationY;
      // 위로는 더 열 곳이 없으므로 딱 멈추지 않고 저항하며 조금만 따라온다.
      drag.set(dy >= 0 ? dy : rubberband(dy, sheetHeight.get() || 400));
    })
    .onEnd((event) => {
      scheduleOnRN(release, event.translationY, event.velocityY);
    });
}

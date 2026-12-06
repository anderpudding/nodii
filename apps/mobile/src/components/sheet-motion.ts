import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, useWindowDimensions } from 'react-native';
import { metrics as m, useReducedMotion } from '../../lib/theme';

/**
 * MOB-04: 시트는 아래에서 올라오고 내려가되, 뒤의 반투명 배경은 제자리에서 흐려지며 사라진다.
 * 네이티브 Modal을 'slide'로 두면 배경까지 같이 내려가므로 Modal은 'fade'로 두고 시트만 직접 움직인다.
 * 부모가 시트를 바로 내리면(메뉴 항목 실행 등) Modal의 fade가 대신 처리한다.
 */
export function useSheetMotion() {
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  const [progress] = useState(() => new Animated.Value(0));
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
    Animated.timing(progress, {
      toValue: 1,
      duration: m.motion.toast,
      easing: Easing.bezier(0.16, 1, 0.3, 1),
      useNativeDriver: true,
    }).start();
  }, [progress]);
  useEffect(() => {
    if (reduced) {
      progress.setValue(1);
      return;
    }
    if (entered.current) return;
    entered.current = true;
    progress.setValue(0);
    enter();
  }, [reduced, progress, enter]);
  /** 사용자가 닫을 때: 시트를 내리고 배경을 흐린 뒤 닫는다. 부모가 닫지 않으면(확인 창 등) 다시 올린다. */
  const leave = useCallback(
    (then: () => void) => {
      if (leaving.current) return;
      if (reduced) {
        then();
        return;
      }
      leaving.current = true;
      Animated.timing(progress, {
        toValue: 0,
        duration: m.motion.toast,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => {
        then();
        setTimeout(() => {
          if (!mounted.current) return;
          leaving.current = false;
          enter();
        }, m.motion.state);
      });
    },
    [reduced, progress, enter],
  );
  return {
    leave,
    reduced,
    scrimStyle: { opacity: progress },
    sheetStyle: {
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [height, 0] }) },
      ],
    },
  };
}

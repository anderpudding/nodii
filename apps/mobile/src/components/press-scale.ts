import { useState } from 'react';
import { Animated } from 'react-native';
import { metrics as m, useReducedMotion } from '../../lib/theme';
import { springPhysics, springs } from '../../lib/motion';

/**
 * Apple 모션 규칙 "Respond on pointer-down": 누르는 순간 바로 살짝 줄어들고,
 * 떼면 스프링으로 돌아온다. 스프링은 지금 값에서 출발하므로 빠르게 두드려도 끊기지 않는다.
 * 모션 감소에서는 크기를 바꾸지 않고 기존 흐림 피드백만 남긴다.
 */
export function usePressScale(pressedScale: number = m.pressedScale) {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const to = (value: number) => {
    if (reduced) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue: value,
      ...springPhysics(springs.press),
      useNativeDriver: true,
    }).start();
  };
  return {
    scaleStyle: { transform: [{ scale }] },
    onPressIn: () => to(pressedScale),
    onPressOut: () => to(1),
  };
}

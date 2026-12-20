import { useLayoutEffect, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { metrics as m, useReducedMotion } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { gestureHysteresis, project, springPhysics, springs } from '../../../lib/motion';

/**
 * MOB-02 + Apple 모션 규칙: 주·달 칸은 끄는 동안 손가락을 1:1로 따라오고,
 * 놓은 속도로 멈출 곳을 내다봐 넘기거나 돌아간다. 넘길 때는 손가락 방향으로 나가고
 * 새 칸은 반대쪽에서 들어와 "어디서 왔는지"가 이어진다(spatial consistency).
 * `pageKey`는 지금 보이는 주·달이며, 바뀐 뒤 그리기 전에 새 칸을 들어올 자리에 둔다.
 */
/** 지금 칸이 나가는 시간(ms). 새 칸은 그 뒤 스프링으로 들어온다. */
const pageOut = 180;

export function usePageSwipe(pageKey: string, onPage: (direction: -1 | 1) => void) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const spring = springPhysics(springs.default);
  const [pageWidth, setPageWidth] = useState(0);
  const previous = useRef(pageKey);
  // 바뀐 주·달을 이전 값과 비교해 들어올 쪽을 정한다(ISO 날짜·월 키는 문자열 순서가 곧 시간 순서).
  // 공유 값을 JS에서 바로 다시 읽으면 UI 스레드 반영 전 값이 나와 방향을 잃으므로 쓰지 않는다.
  // 밀기뿐 아니라 [오늘]로 주를 건너뛸 때도 같은 방향 규칙으로 들어온다.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = pageKey;
    if (before === pageKey) return;
    const w = pageWidth;
    if (reduced || w === 0) {
      x.set(0);
      return;
    }
    x.set((pageKey > before ? 1 : -1) * w);
    x.set(withSpring(0, spring));
    // spring은 매 렌더 새 객체지만 값은 같다. 페이지가 바뀔 때만 실행한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageKey]);
  /**
   * 넘기기 확정: 지금 칸을 손가락 방향으로 내보낸 뒤 주·달을 바꾼다.
   * 애니메이션 끝 콜백은 기기에서 늦거나 오지 않을 때가 있어, 같은 길이의 타이머로 넘긴다.
   */
  function commit(direction: -1 | 1) {
    haptics.selection();
    if (reduced || pageWidth === 0) {
      x.set(0);
      onPage(direction);
      return;
    }
    x.set(
      withTiming(-direction * pageWidth, {
        duration: pageOut,
        easing: Easing.out(Easing.cubic),
      }),
    );
    // 두 번 빠르게 넘기면 두 칸 넘어가는 것이 의도와 같다.
    setTimeout(() => onPage(direction), pageOut);
  }
  const gesture = Gesture.Pan()
    .activeOffsetX([-m.space.md, m.space.md])
    .failOffsetY([-m.space.sm, m.space.sm])
    .onUpdate((event) => {
      x.set(reduced ? 0 : event.translationX);
    })
    .onEnd((event) => {
      const landing = event.translationX + project(event.velocityX);
      const far = Math.max(m.height.touch, width.get() * 0.3);
      if (Math.abs(event.translationX) > gestureHysteresis && Math.abs(landing) > far) {
        scheduleOnRN(commit, landing < 0 ? 1 : -1);
      } else x.set(withSpring(0, { ...spring, velocity: event.velocityX }));
    });
  const style = useAnimatedStyle(() => {
    const w = width.get();
    // 화면 밖으로 반쯤 나가면 흐려져 큰 면이 움직이는 부담을 덜어 준다.
    const fade = w > 0 ? 1 - Math.min(Math.abs(x.get()) / w, 1) * 0.6 : 1;
    return { transform: [{ translateX: x.get() }], opacity: fade };
  });
  return {
    gesture,
    style,
    onLayout: (event: { nativeEvent: { layout: { width: number } } }) => {
      width.set(event.nativeEvent.layout.width);
      setPageWidth(event.nativeEvent.layout.width);
    },
  };
}

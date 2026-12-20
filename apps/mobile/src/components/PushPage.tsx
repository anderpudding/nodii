import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Modal, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { metrics as m, useReducedMotion } from '../../lib/theme';
import { gestureHysteresis, project, springPhysics, springs } from '../../lib/motion';
import { SheetBackdropProvider } from './sheet-backdrop';

/**
 * 앞으로 들어가는 화면이면 true. 뒤로 가서 다시 보이는 화면은 이미 그 자리에 있던 것이므로
 * 오른쪽에서 다시 밀려 들어오지 않는다(들어온 길과 나가는 길이 어긋나지 않게).
 */
export const PushEntryContext = createContext(true);

/**
 * MOB-04 + Apple 내비게이션: 관리 화면처럼 앞으로 밀어 넣는 화면의 공통 틀.
 * 오른쪽에서 밀려 들어오고 같은 길(오른쪽)로 나간다(spatial consistency).
 * 왼쪽 가장자리를 끌면 화면이 손가락을 1:1로 따라오며 뒤의 원래 화면이 보이고,
 * 놓은 속도로 멈출 곳을 내다봐 절반을 넘으면 뒤로 가고 아니면 스프링으로 돌아온다.
 * 이 화면 위에서 큰 시트가 열리면 이 화면이 뒤로 들어간다(SheetBackdropProvider).
 * `children`은 뒤로 가기 함수를 받아 뒤로 버튼에 연결한다.
 */
export function PushPage({
  onClose,
  inline = false,
  children,
}: {
  onClose(): void;
  /** 다른 화면 안에 겹쳐 그릴 때(모달 창 없이). */
  inline?: boolean;
  children(back: () => void): ReactNode;
}) {
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const entered = useRef(false);
  const forward = useContext(PushEntryContext);
  useEffect(() => {
    if (reduced || !forward) {
      entered.current = true;
      x.set(0);
      return;
    }
    if (entered.current) return;
    entered.current = true;
    x.set(width);
    x.set(withSpring(0, { ...springPhysics(springs.default), overshootClamping: true }));
  }, [reduced, forward, width, x]);
  /** 뒤로 가기: 들어온 길로 내보낸 뒤 닫는다. 끝 콜백 대신 같은 길이의 타이머를 쓴다. */
  const back = (velocity = 0) => {
    if (reduced) {
      onClose();
      return;
    }
    x.set(
      withSpring(width, { ...springPhysics(springs.default), velocity, overshootClamping: true }),
    );
    setTimeout(onClose, m.motion.toast);
  };
  const edge = Gesture.Pan()
    .hitSlop({ left: 0, width: m.height.touch })
    .activeOffsetX([-width, gestureHysteresis])
    .failOffsetY([-m.space.lg, m.space.lg])
    .onUpdate((event) => {
      x.set(Math.max(0, event.translationX));
    })
    .onEnd((event) => {
      const landing = event.translationX + project(event.velocityX);
      if (landing > width / 2) scheduleOnRN(back, event.velocityX);
      else x.set(withSpring(0, { ...springPhysics(springs.default), velocity: event.velocityX }));
    });
  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  // 뒤 화면은 앞 화면이 비켜날수록 밝아진다.
  const dimStyle = useAnimatedStyle(() => ({
    opacity: reduced ? 0 : 0.12 * (1 - Math.min(x.get() / Math.max(width, 1), 1)),
  }));
  const moving = (
    <GestureDetector gesture={edge}>
      <Animated.View style={[styles.fill, styles.edgeShadow, pageStyle]}>
        <SheetBackdropProvider>{children(() => back())}</SheetBackdropProvider>
      </Animated.View>
    </GestureDetector>
  );
  if (inline) return moving;
  return (
    // 투명 모달이라 가장자리를 끄는 동안 뒤의 원래 화면이 보인다.
    <Modal visible transparent animationType="none" onRequestClose={() => back()}>
      <GestureHandlerRootView style={styles.fill}>
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.dim, dimStyle]}
        />
        {moving}
      </GestureHandlerRootView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { backgroundColor: '#000' },
  edgeShadow: { boxShadow: '-8px 0 24px rgba(17,19,24,0.12)' },
});

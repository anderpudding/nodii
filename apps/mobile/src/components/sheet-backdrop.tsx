import { createContext, useContext, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { metrics as m, useTheme } from '../../lib/theme';

const BackdropContext = createContext<SharedValue<number> | null>(null);

/** large 시트가 뒤 화면을 밀어 넣는 정도(0 없음 ~ 1 다 열림). 시트 쪽에서 쓴다. */
export function useSheetBackdrop() {
  return useContext(BackdropContext);
}

/**
 * HIG Sheets(iOS 페이지 시트): 화면을 거의 채우는 시트가 열리면 뒤 화면이 살짝 작아지고
 * 모서리가 둥글어지며 뒤로 물러나, 지금 일이 시트 안에 있다는 것을 공간으로 보여 준다.
 * 시트를 끌어 내리면 같은 비율로 다시 나온다. 시트는 별도 모달 창이라 앱 뿌리에서 값을 받아 그린다.
 */
export function SheetBackdropProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const cover = useSharedValue(0);
  const style = useAnimatedStyle(() => {
    const value = cover.get();
    return {
      transform: [{ scale: 1 - 0.06 * value }, { translateY: 10 * value }],
      borderRadius: value > 0 ? m.radius.sheet * value : 0,
      overflow: value > 0 ? 'hidden' : 'visible',
    };
  });
  // 밀려 들어갈 때만 드러나는 검정 바탕. 평소에는 투명해서 아래 화면(모달 뒤)을 가리지 않는다.
  const underlay = useAnimatedStyle(() => ({ opacity: cover.get() > 0 ? 1 : 0 }));
  return (
    <BackdropContext.Provider value={cover}>
      <Animated.View pointerEvents="none" style={[styles.underlay, underlay]} />
      <Animated.View style={[styles.fill, { backgroundColor: colors.bg }, style]}>
        {children}
      </Animated.View>
    </BackdropContext.Provider>
  );
}
const styles = StyleSheet.create({
  fill: { flex: 1 },
  underlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: '#000' },
});

import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { metrics as m, useTheme } from '../../lib/theme';

/** 토스트가 아래 버튼을 가리지 않도록 띄울 높이. */
export const bottomBarHeight = (bottomInset: number) =>
  m.height.button + m.space.lg + Math.max(bottomInset, m.space.lg);

/**
 * MOB-04: 관리 화면의 아래 고정 버튼은 모두 안전 영역 바로 위에 같은 높이로 놓는다.
 * inline 화면은 바깥 화면이 이미 안전 영역을 비워 두므로 모자란 만큼만 더한다.
 */
export function BottomBar({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      testID="bottom-bar"
      style={[
        styles.bar,
        {
          paddingBottom: Math.max(bottom, m.space.lg) - (inline ? bottom : 0),
          backgroundColor: colors.bg,
          borderTopColor: colors.line,
        },
      ]}
    >
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { paddingHorizontal: m.space.lg, paddingTop: m.space.lg, borderTopWidth: m.border },
});

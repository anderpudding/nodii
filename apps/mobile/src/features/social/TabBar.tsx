import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { socialTabs, type SocialTab } from '@nodii/core';
import { t } from '@nodii/i18n';
import {
  metrics as m,
  useHighContrast,
  useReducedMotion,
  useReducedTransparency,
  useTheme,
} from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { springPhysics, springs } from '../../../lib/motion';
import { SocialIcon } from './Primitives';

const item = { width: 64, height: 48 };
const barHeight = 60;

/**
 * SOC 탭바 + HIG Liquid Glass: 탭바는 내용 위에 떠 있는 기능 층이라 시스템 유리 재질을 쓴다.
 * iOS 26 미만·투명도 줄이기에서는 지금과 같은 불투명 표면, 대비 높이기에서는 테두리를 진하게 한다.
 * 선택 표시는 고른 탭으로 스프링으로 미끄러진다(모션 감소에서는 바로 옮긴다).
 */
export function TabBar({
  active,
  bottom,
  onSelect,
}: {
  active: SocialTab;
  bottom: number;
  onSelect(tab: SocialTab): void;
}) {
  const { colors, isDark } = useTheme();
  const reducedTransparency = useReducedTransparency();
  const highContrast = useHighContrast();
  const reduced = useReducedMotion();
  const glass = isLiquidGlassAvailable() && !reducedTransparency;
  const index = Math.max(0, socialTabs.indexOf(active));
  const [position] = useState(() => new Animated.Value(index));
  useEffect(() => {
    if (reduced) {
      position.setValue(index);
      return;
    }
    Animated.spring(position, {
      toValue: index,
      ...springPhysics(springs.default),
      useNativeDriver: true,
    }).start();
  }, [index, reduced, position]);
  const border = highContrast
    ? `0 0 0 1px ${isDark ? 'rgba(255,255,255,0.4)' : 'rgba(17,19,24,0.4)'}`
    : isDark
      ? '0 0 0 1px rgba(255,255,255,0.07)'
      : '0 0 0 1px rgba(17,19,24,0.05)';
  const content = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.selection,
          {
            // 유리 위의 선택은 칠한 칩이 아니라 살짝 밝힌(어둡힌) 렌즈로 둔다.
            backgroundColor: glass
              ? isDark
                ? 'rgba(255,255,255,0.16)'
                : 'rgba(17,19,24,0.07)'
              : colors.tabSelected,
            transform: [
              {
                translateX: position.interpolate({
                  inputRange: [0, Math.max(1, socialTabs.length - 1)],
                  outputRange: [0, Math.max(1, socialTabs.length - 1) * (item.width + m.space.xs)],
                }),
              },
            ],
          },
        ]}
      />
      {socialTabs.map((name) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityLabel={t(`tabs.${name}`)}
          accessibilityState={{ selected: active === name }}
          onPress={() => {
            if (active !== name) haptics.selection();
            onSelect(name);
          }}
          style={({ pressed }) => [styles.item, { opacity: pressed ? m.pressedOpacity : 1 }]}
        >
          <SocialIcon name={name} color={active === name ? colors.ink : colors.muted} />
        </Pressable>
      ))}
    </>
  );
  const frame = [styles.bar, { bottom: bottom + 6 }];
  return glass ? (
    <GlassView
      accessibilityRole="tablist"
      glassEffectStyle="regular"
      isInteractive
      colorScheme={isDark ? 'dark' : 'light'}
      style={[frame, highContrast && { boxShadow: border }]}
    >
      {content}
    </GlassView>
  ) : (
    <View
      accessibilityRole="tablist"
      style={[
        frame,
        {
          backgroundColor: colors.surface,
          boxShadow: isDark
            ? `0 8px 28px rgba(0,0,0,0.55), ${border}`
            : `0 8px 28px rgba(17,19,24,0.14), ${border}`,
        },
      ]}
    >
      {content}
    </View>
  );
}
const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.xs,
    height: barHeight,
    paddingHorizontal: m.space.sm,
    borderRadius: m.radius.pill,
  },
  item: {
    width: item.width,
    height: item.height,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: m.radius.pill,
  },
  selection: {
    position: 'absolute',
    left: m.space.sm,
    top: (barHeight - item.height) / 2,
    width: item.width,
    height: item.height,
    borderRadius: m.radius.pill,
  },
});

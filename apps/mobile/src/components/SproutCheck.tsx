import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { SPROUT_BODY, SPROUT_LEAVES, SPROUT_CHECK, SPROUT_DASH, checkColor } from '@nodii/core';
import { metrics as m, useHighContrast, useReducedMotion, useTheme } from '../../lib/theme';
import { springPhysics, springs } from '../../lib/motion';

/** 두 행 렌더러가 같은 싹이와 모션·접근성 외곽선을 공유한다 (TODO-02, ROUT-05). */
export function SproutCheck({
  color,
  done = false,
  skipped = false,
  size = m.glyph.check,
}: {
  color: string;
  done?: boolean;
  skipped?: boolean;
  size?: number;
}) {
  const { colors } = useTheme();
  const highContrast = useHighContrast();
  const reduced = useReducedMotion();
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    pop.stopAnimation();
    if (!done || reduced) {
      pop.setValue(1);
      return;
    }
    pop.setValue(0);
    // 완료는 작은 기쁨의 순간이라 살짝 튀는 스프링으로 잎이 돋는다.
    const animation = Animated.spring(pop, {
      toValue: 1,
      ...springPhysics(springs.pop),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [done, reduced, pop]);
  return (
    <View accessible={false} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path
          testID="sprout-body"
          d={SPROUT_BODY}
          fill={done ? color : colors.box}
          stroke={!done && highContrast ? colors.muted : 'none'}
          strokeWidth={1.4}
        />
        {!done && skipped && (
          <Path
            testID="sprout-dash"
            d={SPROUT_DASH}
            fill="none"
            stroke={colors.muted}
            strokeWidth={2.7}
            strokeLinecap="round"
          />
        )}
      </Svg>
      {done && (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { transform: [{ scale: pop }] }]}
        >
          <Svg width={size} height={size} viewBox="0 0 24 24">
            <Path testID="sprout-leaves" d={SPROUT_LEAVES} fill={color} />
            <Path
              testID="sprout-check"
              d={SPROUT_CHECK}
              fill="none"
              stroke={checkColor(color)}
              strokeWidth={2.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

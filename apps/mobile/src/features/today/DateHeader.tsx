import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { t } from '@nodii/i18n';
import { metrics as m, useReducedMotion, useTheme } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { springPhysics, springs } from '../../../lib/motion';

interface CalendarViewProps {
  expanded: boolean;
  onExpanded(value: boolean): void;
}

/** MOB-02: 주간·월간 선택은 읽기 전용 화면에서도 같은 터치 영역을 쓴다. */
export function CalendarViewSwitch({ expanded, onExpanded }: CalendarViewProps) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  // HIG Segmented controls + Apple 모션: 선택 표시가 고른 칸으로 미끄러져 무엇이 바뀌었는지 보여 준다.
  const [thumb] = useState(() => new Animated.Value(expanded ? 1 : 0));
  useEffect(() => {
    if (reduced) {
      thumb.setValue(expanded ? 1 : 0);
      return;
    }
    Animated.spring(thumb, {
      toValue: expanded ? 1 : 0,
      ...springPhysics(springs.default),
      useNativeDriver: true,
    }).start();
  }, [expanded, reduced, thumb]);
  return (
    <View accessibilityRole="radiogroup" style={[s.segment, { backgroundColor: colors.chip }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          s.thumb,
          {
            backgroundColor: colors.ink,
            transform: [
              {
                translateX: thumb.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, m.height.touch],
                }),
              },
            ],
          },
        ]}
      />
      {([false, true] as const).map((option) => (
        <Pressable
          key={String(option)}
          hitSlop={{ top: m.space.xs, bottom: m.space.xs }}
          accessibilityRole="radio"
          accessibilityLabel={t(option ? 'mobile.view.month' : 'mobile.view.week')}
          accessibilityState={{ checked: expanded === option }}
          onPress={() => {
            if (expanded !== option) haptics.selection();
            onExpanded(option);
          }}
          style={({ pressed }) => [s.option, { opacity: pressed ? m.pressedOpacity : 1 }]}
        >
          {/* 선택 동그라미와 칸 너비가 고정이라 글자가 그 안에 머무는 만큼만 키운다. */}
          <Text
            maxFontSizeMultiplier={1.4}
            style={[s.letter, { color: expanded === option ? colors.bg : colors.ink2 }]}
          >
            {option ? 'M' : 'W'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** SOC-32: 하루 메뉴 유무와 상관없이 월 제목과 달력을 같은 위치에 둔다. */
export function SocialDateHeader({
  monthLabel,
  onToday,
  expanded,
  onExpanded,
  children,
}: CalendarViewProps & { monthLabel: string; onToday(): void; children?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View testID="today-top" style={s.row}>
      <Pressable
        style={({ pressed }) => [s.month, { opacity: pressed ? m.pressedOpacity : 1 }]}
        accessibilityRole="button"
        accessibilityLabel={t('calendar.monthToday', { month: monthLabel })}
        onPress={onToday}
      >
        <Text numberOfLines={1} adjustsFontSizeToFit style={[s.heading, { color: colors.ink }]}>
          {monthLabel}
        </Text>
      </Pressable>
      <CalendarViewSwitch expanded={expanded} onExpanded={onExpanded} />
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    minHeight: m.space.page,
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.xs,
    paddingHorizontal: m.space.lg,
  },
  month: { flex: 1, minHeight: m.height.touch, justifyContent: 'center' },
  heading: {
    fontFamily: m.fontExtraBold,
    fontWeight: '800',
    fontSize: m.type.month,
    letterSpacing: -0.6,
  },
  segment: { flexDirection: 'row', borderRadius: m.radius.pill },
  thumb: {
    position: 'absolute',
    top: (m.height.touch - m.height.segmentMark) / 2,
    left: (m.height.touch - m.height.segmentMark) / 2,
    width: m.height.segmentMark,
    height: m.height.segmentMark,
    borderRadius: m.radius.pill,
  },
  option: {
    width: m.height.touch,
    minHeight: m.height.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: m.radius.pill,
  },
  letter: {
    minWidth: m.height.segmentMark,
    minHeight: m.height.segmentMark,
    lineHeight: m.height.segmentMark,
    borderRadius: m.radius.pill,
    textAlign: 'center',
    fontFamily: m.fontExtraBold,
    fontSize: m.type.button,
  },
});

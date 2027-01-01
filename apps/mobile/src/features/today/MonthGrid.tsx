import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import { monthKeyOf, weekdayOf, type DaySummary, type ISODate } from '@nodii/core';
import { getLocale, weekdayName, t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../../lib/theme';
import { DayCell } from './DayCell';
import { usePageSwipe } from '../../components/gestures/page-swipe';
import { haptics } from '../../../lib/haptics';
import { mobileMonthWeeks } from './calendar-model';

/** CAL-01/MOB-02: 달 밀기는 격자 안에서만 받으며 행 밀기의 responder와 겹치지 않는다. */
export function MonthGrid({
  month,
  weekStart,
  today,
  selectedDate,
  summary,
  stampColors,
  onSelect,
  onMove,
  isDisabled,
}: {
  month: string;
  weekStart: 0 | 1;
  today: ISODate;
  selectedDate: ISODate;
  summary: Map<ISODate, DaySummary>;
  stampColors?: Map<ISODate, string[]>;
  onSelect(date: ISODate): void;
  onMove(direction: -1 | 1): void;
  isDisabled?(date: ISODate): boolean;
}) {
  const { colors } = useTheme();
  const weeks = mobileMonthWeeks(month, weekStart);
  const swipe = usePageSwipe(month, onMove);
  return (
    <View style={styles.clip} onLayout={swipe.onLayout}>
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View
          testID="month-grid"
          accessibilityLabel={t('calendar.month')}
          accessibilityActions={[
            { name: 'decrement', label: t('calendar.previousMonth') },
            { name: 'increment', label: t('calendar.nextMonth') },
          ]}
          onAccessibilityAction={(event) => {
            if (event.nativeEvent.actionName === 'decrement') onMove(-1);
            if (event.nativeEvent.actionName === 'increment') onMove(1);
          }}
          style={[
            styles.grid,
            { backgroundColor: colors.bg, borderBottomColor: colors.line },
            swipe.style,
          ]}
        >
          <View style={styles.week}>
            {weeks[0]!.map((date, i) => (
              <Text
                key={date}
                numberOfLines={getLocale() === 'en' ? 1 : undefined}
                adjustsFontSizeToFit={getLocale() === 'en'}
                style={[
                  styles.weekday,
                  {
                    color:
                      (i + weekStart) % 7 === 0
                        ? colors.sun
                        : (i + weekStart) % 7 === 6
                          ? colors.sat
                          : colors.muted,
                  },
                ]}
              >
                {weekdayName(weekdayOf(date) as 0 | 1 | 2 | 3 | 4 | 5 | 6, 'short')}
              </Text>
            ))}
          </View>
          {weeks.map((week) => (
            <View key={week[0]} testID="month-week" style={styles.week}>
              {week.map((date) =>
                monthKeyOf(date) === month ? (
                  <DayCell
                    key={date}
                    date={date}
                    today={today}
                    selected={date === selectedDate}
                    summary={summary.get(date)}
                    goalColors={stampColors?.get(date)}
                    monthly
                    disabled={isDisabled?.(date)}
                    onPress={() => {
                      if (date !== selectedDate) haptics.selection();
                      onSelect(date);
                    }}
                  />
                ) : (
                  <View
                    key={date}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={styles.emptyCell}
                  />
                ),
              )}
            </View>
          ))}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  grid: { paddingHorizontal: m.space.sm, paddingBottom: m.space.sm, borderBottomWidth: 0 },
  week: { flexDirection: 'row' },
  emptyCell: { flex: 1, minWidth: m.height.touch },
  weekday: {
    flex: 1,
    textAlign: 'center',
    fontFamily: m.fontSemiBold,
    fontSize: m.type.label,
    paddingVertical: m.space.sm,
  },
});

import { GestureDetector } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';
import { StyleSheet, View } from 'react-native';
import { addDays, type DaySummary, type ISODate } from '@nodii/core';
import { t } from '@nodii/i18n';
import { DayCell } from './DayCell';
import { metrics as m, useTheme } from '../../../lib/theme';
import { haptics } from '../../../lib/haptics';
import { usePageSwipe } from '../../components/gestures/page-swipe';

/** MOB-02: 주 이동 제스처와 VoiceOver 대체 동작으로 같은 7칸을 이동한다. */
export function WeekStrip({
  dates,
  today,
  selectedDate,
  summary,
  stampColors,
  onSelect,
}: {
  dates: ISODate[];
  today: ISODate;
  selectedDate: ISODate;
  summary: Map<ISODate, DaySummary>;
  stampColors?: Map<ISODate, string[]>;
  onSelect(date: ISODate): void;
}) {
  const { colors } = useTheme();
  const move = (direction: -1 | 1) => onSelect(addDays(selectedDate, direction * 7));
  const swipe = usePageSwipe(dates[0] ?? selectedDate, move);
  return (
    <View style={styles.clip} onLayout={swipe.onLayout}>
      <GestureDetector gesture={swipe.gesture}>
        <Animated.View
          accessibilityLabel={t('calendar.week')}
          accessibilityActions={[
            { name: 'decrement', label: t('calendar.previousWeek') },
            { name: 'increment', label: t('calendar.nextWeek') },
          ]}
          onAccessibilityAction={(event) =>
            move(event.nativeEvent.actionName === 'decrement' ? -1 : 1)
          }
          style={[
            styles.strip,
            { backgroundColor: colors.bg, borderBottomColor: colors.line },
            swipe.style,
          ]}
        >
          {dates.map((date) => (
            <DayCell
              key={date}
              date={date}
              today={today}
              selected={date === selectedDate}
              summary={summary.get(date)}
              goalColors={stampColors?.get(date)}
              onPress={() => {
                if (date !== selectedDate) haptics.selection();
                onSelect(date);
              }}
            />
          ))}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  strip: {
    flexDirection: 'row',
    paddingHorizontal: m.space.sm,
    paddingBottom: m.space.sm,
    borderBottomWidth: 0,
  },
});

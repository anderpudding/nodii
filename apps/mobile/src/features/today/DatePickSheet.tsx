import { completedStampColors } from './stamp-colors';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import {
  adjacentMonthKey,
  useGoals,
  useMonthTodos,
  useRoutines,
  useMonthRoutineLogs,
  type NodiiClient,
} from '@nodii/api';
import { monthGridRange, monthKeyOf, type ISODate } from '@nodii/core';
import { getLocale, formatISODate, t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../../lib/theme';
import { BottomSheet } from '../../components/BottomSheet';
import { CalendarArrow } from '../../components/CalendarArrow';
import { Button } from '../../components/Button';
import { MonthGrid } from './MonthGrid';
import { quickDates } from './calendar-model';
import { weekSummary } from './model';

/** TODO-05/11/MOB-03: 단건·묶음·추가 날짜가 같은 즉시 선택 시트를 사용한다. */
export function DatePickSheet({
  client,
  userId,
  title,
  date,
  today,
  weekStart,
  onSelect,
  onClose,
  allowSameDate = false,
  timeZone = 'UTC',
  quick = true,
  before,
}: {
  client: NodiiClient;
  userId: string;
  title: string;
  date: ISODate;
  today: ISODate;
  weekStart: 0 | 1;
  onSelect(date: ISODate): void;
  onClose(): void;
  allowSameDate?: boolean;
  timeZone?: string;
  /** 오늘·내일·다음 주 바로 고르기. 지난 날을 고르는 가져오기에서는 숨긴다. */
  quick?: boolean;
  /** 이 날짜보다 앞선 날만 고를 수 있다(지난 미완료 가져오기). */
  before?: ISODate;
}) {
  const { colors } = useTheme();
  const [month, setMonth] = useState(monthKeyOf(date));
  const goals = useGoals(client, userId);
  const todos = useMonthTodos(client, userId, month, weekStart);
  const routines = useRoutines(client, userId);
  const logs = useMonthRoutineLogs(client, userId, month, weekStart);
  const { from, to } = monthGridRange(month, weekStart);
  const summary = useMemo(
    () =>
      weekSummary(
        goals.data ?? [],
        todos.data ?? [],
        from,
        to,
        timeZone,
        routines.data ?? [],
        logs.data ?? [],
      ),
    [goals.data, todos.data, from, to, timeZone, routines.data, logs.data],
  );
  const stampColors = useMemo(
    () =>
      completedStampColors(
        {
          goals: goals.data ?? [],
          todos: todos.data ?? [],
          routines: routines.data ?? [],
          logs: logs.data ?? [],
          from,
          to,
          timeZone,
        },
        summary,
      ),
    [goals.data, todos.data, routines.data, logs.data, from, to, timeZone, summary],
  );
  const queries = [todos, goals, routines, logs];
  const failed = queries.some((query) => query.isError);
  const loading = queries.some((query) => query.isPending);
  const isDisabled = before ? (value: ISODate) => value >= before : undefined;
  function select(next: ISODate) {
    if (isDisabled?.(next)) return;
    onClose();
    if (allowSameDate || next !== date) onSelect(next);
  }
  // 추가 입력의 키보드는 날짜 선택을 가리지 않게 진입 버튼에서 먼저 내린다.
  return (
    <BottomSheet title={title} testID="date-pick-sheet" onClose={onClose}>
      {quick && (
        <View style={[styles.quick, getLocale() === 'en' && { flexWrap: 'wrap' }]}>
          {quickDates(today).map((value, i) => (
            <Button
              key={value}
              label={t((['day.today', 'date.tomorrow', 'date.nextWeek'] as const)[i]!)}
              secondary
              pill
              onPress={() => select(value)}
            />
          ))}
        </View>
      )}
      <View style={styles.navigation}>
        <CalendarArrow direction={-1} onPress={() => setMonth(adjacentMonthKey(month, -1))} />
        <Text style={[styles.month, { color: colors.ink }]}>
          {formatISODate(`${month}-01`, { year: 'numeric', month: 'long' })}
        </Text>
        <CalendarArrow direction={1} onPress={() => setMonth(adjacentMonthKey(month, 1))} />
      </View>
      {failed ? (
        <Button
          label={t('common.tryAgain')}
          secondary
          onPress={() => {
            for (const query of queries) void query.refetch();
          }}
        />
      ) : null}
      {(loading || failed) && (
        <Text
          accessibilityRole={failed ? 'alert' : undefined}
          style={[styles.supporting, { color: colors.muted }]}
        >
          {t(failed ? 'mobile.calendar.failed' : 'mobile.calendar.loading')}
        </Text>
      )}
      <MonthGrid
        month={month}
        weekStart={weekStart}
        today={today}
        selectedDate={date}
        summary={summary}
        stampColors={stampColors}
        onSelect={select}
        onMove={(direction) => setMonth(adjacentMonthKey(month, direction))}
        isDisabled={isDisabled}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  quick: { flexDirection: 'row', gap: m.space.sm },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: m.space.sm },
  month: { flex: 1, textAlign: 'center', fontFamily: m.fontBold, fontSize: m.type.button },
  supporting: { fontFamily: m.fontMedium, fontSize: m.type.supporting },
});

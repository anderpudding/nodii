import { useToast } from '../../components/Toast';
import { SocialIcon } from '../social/Primitives';
import { useOnline } from '../../../lib/connectivity';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/Text';
import type { NodiiClient, TodoRecord } from '@nodii/api';
import { addDays, type Goal, type ISODate } from '@nodii/core';
import { t } from '@nodii/i18n';
import { metrics as m, useTheme } from '../../../lib/theme';
import { BottomSheet } from '../../components/BottomSheet';
import { ActionIcon } from '../../components/ActionIcon';
import { Goals } from '../goals/Goals';
import { RoutineList } from '../routines/RoutineList';
import { DatePickSheet } from './DatePickSheet';
import { dayMenuReasons } from './day-menu-model';
import type { useDayActions } from './useDayActions';

/**
 * 오늘 화면의 메뉴: 목표·루틴 관리로 바로 가고, 하루 단위 묶음 동작(TODO-10~12)을 같은 순서로 둔다.
 * 비활성 이유는 화면에 적지 않고 흐린 색과 접근성 힌트로만 알린다.
 */
export function DayMenu({
  client,
  userId,
  date,
  today,
  goals,
  items,
  ready,
  weekStart,
  timeZone = 'UTC',
  actions,
  sliders = false,
}: {
  client: NodiiClient;
  userId: string;
  date: ISODate;
  today: ISODate;
  goals: Goal[];
  items: TodoRecord[];
  ready: boolean;
  weekStart: 0 | 1;
  timeZone?: string;
  sliders?: boolean;
  actions: ReturnType<typeof useDayActions>;
}) {
  const { colors } = useTheme();
  const online = useOnline();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState<'move' | 'import' | null>(null);
  const [page, setPage] = useState<'goals' | 'routines' | null>(null);
  const targets = items.filter((row) => row.date === date && !row.isDone && !row.deletedAt);
  const reasons = dayMenuReasons({
    date,
    today,
    ready,
    busy: actions.dateBusy(date),
    count: targets.length,
  });
  const offline = !online && !sliders ? 'sync.writeDisabled' : null;
  const entries = [
    {
      id: 'goals',
      glyph: 'goals',
      label: t('goal.manage'),
      reason: null,
      write: false,
      run: () => {
        setOpen(false);
        setPage('goals');
      },
    },
    {
      id: 'routines',
      glyph: 'routines',
      label: t('routine.manage'),
      reason: null,
      write: false,
      run: () => {
        setOpen(false);
        setPage('routines');
      },
    },
    {
      id: 'import',
      glyph: 'import',
      label: t('day.menu.import'),
      reason: offline ?? reasons.import,
      write: true,
      run: () => {
        setOpen(false);
        setPicking('import');
      },
    },
    {
      id: 'move',
      glyph: 'move',
      label: t('day.menu.move'),
      reason: offline ?? reasons.targets,
      write: true,
      run: () => {
        setOpen(false);
        setPicking('move');
      },
    },
    {
      id: 'delete',
      glyph: 'delete',
      label: t('day.menu.delete'),
      reason: offline ?? reasons.targets,
      write: true,
      run: () => {
        setOpen(false);
        const snapshot = targets;
        Alert.alert(
          t('day.menu.delete.confirm', { count: snapshot.length }),
          t('day.menu.delete.description'),
          [
            { text: t('mobile.add.cancel'), style: 'cancel' },
            {
              text: t('todo.action.delete'),
              style: 'destructive',
              onPress: () => void actions.deleteTodos(snapshot),
            },
          ],
        );
      },
    },
  ] as const;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('mobile.dayMenu.open')}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.trigger,
          {
            borderColor: 'transparent',
            opacity: pressed ? m.pressedOpacity : 1,
          },
        ]}
      >
        {sliders ? (
          <SocialIcon name="sliders" color={colors.ink} size={20} />
        ) : (
          <Text accessible={false} style={[styles.heading, { color: colors.ink }]}>
            ⋯
          </Text>
        )}
      </Pressable>
      {open && (
        <BottomSheet testID="day-menu-sheet" bottomCancel onClose={() => setOpen(false)}>
          {entries.map((entry) => (
            <View key={entry.id}>
              {(entry.id === 'import' || entry.id === 'delete') && (
                <View style={[styles.divider, { backgroundColor: colors.line }]} />
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={entry.label}
                accessibilityHint={entry.reason ? t(entry.reason) : undefined}
                disabled={!!entry.reason}
                accessibilityState={{ disabled: !!entry.reason }}
                onPress={() => {
                  if (entry.write && sliders && !online) {
                    setOpen(false);
                    toast(() => t('sync.writeDisabled'));
                  } else entry.run();
                }}
                style={({ pressed }) => [
                  styles.item,
                  {
                    borderColor: colors.surface,
                    opacity: pressed ? m.pressedOpacity : 1,
                  },
                ]}
              >
                <ActionIcon
                  action={entry.glyph}
                  color={
                    entry.reason ? colors.muted : entry.id === 'delete' ? colors.danger : colors.ink
                  }
                />
                <Text
                  style={[
                    styles.label,
                    {
                      color: entry.reason
                        ? colors.muted
                        : entry.id === 'delete'
                          ? colors.danger
                          : colors.ink,
                    },
                  ]}
                >
                  {entry.label}
                </Text>
              </Pressable>
            </View>
          ))}
        </BottomSheet>
      )}
      {picking === 'move' && (
        <DatePickSheet
          client={client}
          userId={userId}
          title={t('day.menu.targets', { count: targets.length })}
          date={date}
          today={today}
          weekStart={weekStart}
          timeZone={timeZone}
          onClose={() => setPicking(null)}
          onSelect={(next) => void actions.moveTo(targets, next)}
        />
      )}
      {picking === 'import' && (
        <DatePickSheet
          client={client}
          userId={userId}
          title={t('day.menu.importPick')}
          date={addDays(today, -1)}
          allowSameDate
          before={today}
          today={today}
          weekStart={weekStart}
          timeZone={timeZone}
          quick={false}
          onClose={() => setPicking(null)}
          onSelect={(source) => void actions.importFrom(source, today, goals)}
        />
      )}
      {page === 'goals' && (
        <Goals
          client={client}
          userId={userId}
          backLabel={t('settings.backToday')}
          onClose={() => setPage(null)}
        />
      )}
      {page === 'routines' && (
        <RoutineList
          client={client}
          userId={userId}
          backLabel={t('settings.backToday')}
          date={date}
          today={today}
          weekStart={weekStart}
          timeZone={timeZone}
          onClose={() => setPage(null)}
        />
      )}
    </>
  );
}
const styles = StyleSheet.create({
  trigger: {
    minHeight: m.height.touch,
    minWidth: m.height.touch,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: m.selectionRing,
    borderRadius: m.radius.field,
  },
  heading: { fontFamily: m.fontBold, fontSize: m.type.heading },
  item: {
    minHeight: m.height.menu,
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.lg,
    paddingVertical: m.space.sm,
    borderWidth: m.selectionRing,
    borderRadius: m.radius.field,
  },
  label: { flex: 1, fontFamily: m.fontMedium, fontSize: m.type.body },
  divider: { height: m.border, marginVertical: m.space.sm },
});

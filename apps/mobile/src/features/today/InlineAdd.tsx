import { useContext } from 'react';
import { VisibilityContext } from '../social/VisibilityContext';
import { SproutCheck } from '../../components/SproutCheck';
import { ActionIcon } from '../../components/ActionIcon';
import { useEffect, useRef, useState } from 'react';
import { InputAccessoryView, Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../../components/Text';
import * as crypto from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import {
  monthTodosOptions,
  queryKeys,
  useCreateTodo,
  type NodiiClient,
  type TodoRecord,
} from '@nodii/api';
import { goalInk, monthKeyOf, normalizeTitle, type Goal, type ISODate } from '@nodii/core';
import { formatISODate, t, withParticle } from '@nodii/i18n';
import { useOnline } from '../../../lib/connectivity';
import { metrics as m, useTheme } from '../../../lib/theme';
import { useUIStore } from '../../stores/ui';
import { useToast } from '../../components/Toast';
import { DatePickSheet } from './DatePickSheet';
import { newTodo, submissionTitle } from './model';

/** TODO-01/MOB-03/05: 기존 추가 mutation을 목표 아래에서 연속 입력하며 실패도 복원한다. */
export function InlineAdd({
  client,
  userId,
  goal,
  date: initialDate,
  today,
  weekStart,
  timeZone,
  isDateLocked,
  onClose,
  onFocus,
}: {
  client: NodiiClient;
  userId: string;
  goal: Goal;
  date: ISODate;
  today: ISODate;
  weekStart: 0 | 1;
  timeZone: string;
  isDateLocked(date: ISODate): boolean;
  onClose(): void;
  /** 입력 줄이 보이도록 화면이 스크롤할 기준(입력 줄 View)을 넘긴다. */
  onFocus(row: View | null): void;
}) {
  const { colors, isDark } = useTheme();
  const ink = goalInk(goal.color, colors.chip, isDark);
  const online = useOnline();
  const social = useContext(VisibilityContext);
  const cache = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(initialDate);
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  const input = useRef<TextInput>(null);
  const row = useRef<View>(null);
  const busy = useRef(false);
  const submittedTitle = useRef('');
  const accessoryId = `add-${goal.id}`;
  useEffect(() => {
    const subscription = Keyboard.addListener('keyboardDidShow', () => onFocus(row.current));
    return () => subscription.remove();
  }, [onFocus]);
  const create = useCreateTodo(client, weekStart, {
    // 입력을 요청 중 닫아도 훅의 오류 안내는 실행된다 (NFR-12).
    onError: () => {
      const failedTitle = submittedTitle.current;
      toast(() =>
        t('todo.add.failed', {
          title: failedTitle,
          particle: withParticle(failedTitle).slice(failedTitle.length),
        }),
      );
      setTitle((draft) => draft || failedTitle);
    },
  });
  async function submit(event?: unknown) {
    const value = submissionTitle(title, event);
    if (!goal || busy.current || isDateLocked(date)) return;
    if (!online) {
      if (social && value) toast(() => t('sync.writeDisabled'));
      return;
    }
    if (!value) {
      if (!title.trim()) onClose();
      return;
    }
    busy.current = true;
    let rows: TodoRecord[];
    try {
      await cache.ensureQueryData(monthTodosOptions(client, userId, monthKeyOf(date), weekStart));
      rows = cache.getQueryData<TodoRecord[]>(queryKeys.todos(monthKeyOf(date))) ?? [];
    } catch {
      busy.current = false;
      toast(() => t('todo.save.failed'));
      return;
    }
    const todo = newTodo(crypto.randomUUID(), goal.id, date, value, rows);
    if (!todo) {
      busy.current = false;
      return;
    }
    submittedTitle.current = todo.title;
    setTitle('');
    input.current?.focus();
    try {
      await create.mutateAsync(todo);
      // 입력을 요청 중 닫아도 직전에 추가한 목표는 성공 뒤 기억한다.
      useUIStore.getState().rememberAddedGoal(todo.goalId);
    } catch {
      // 훅의 onError가 롤백·제목 복원·토스트를 모두 처리한다.
    } finally {
      busy.current = false;
    }
  }
  const dateLabel = formatISODate(date, {
    month: 'long',
    day: 'numeric',
  });
  return (
    <View style={styles.container}>
      <View ref={row} style={styles.row}>
        <View accessible={false} style={styles.checkSpace}>
          <SproutCheck color={goal.color} />
        </View>
        <TextInput
          ref={input}
          autoFocus
          value={title}
          onChangeText={setTitle}
          accessibilityLabel={t('todo.title')}
          placeholder={t('mobile.add.placeholder')}
          placeholderTextColor={colors.muted}
          selectionColor={ink}
          inputAccessoryViewID={accessoryId}
          returnKeyType="done"
          submitBehavior="submit"
          blurOnSubmit={false}
          onSubmitEditing={(event) => void submit(event.nativeEvent)}
          onFocus={() => onFocus(row.current)}
          onBlur={() => {
            if (!pickingRef.current) onClose();
          }}
          style={[styles.input, { color: colors.ink, borderBottomColor: ink }]}
        />
      </View>
      <InputAccessoryView nativeID={accessoryId} backgroundColor={colors.bg}>
        <View
          style={[styles.accessory, { backgroundColor: colors.bg, borderTopColor: colors.line }]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile.add.date.pick')}
            onPress={() => {
              pickingRef.current = true;
              setPicking(true);
              Keyboard.dismiss();
            }}
            style={({ pressed }) => [styles.date, { opacity: pressed ? m.pressedOpacity : 1 }]}
          >
            <ActionIcon action="move" color={colors.ink2} />
            <Text style={[styles.label, { color: colors.ink2 }]}>
              {date === today ? t('mobile.add.date.today', { date: dateLabel }) : dateLabel}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('mobile.add.action')}
            accessibilityState={{
              busy: create.isPending,
              disabled:
                (!social && !online) ||
                !normalizeTitle(title) ||
                create.isPending ||
                isDateLocked(date),
            }}
            disabled={
              (!social && !online) ||
              !normalizeTitle(title) ||
              create.isPending ||
              isDateLocked(date)
            }
            onPress={() => void submit()}
            style={({ pressed }) => [
              styles.action,
              { opacity: pressed || (!social && !online) ? m.pressedOpacity : 1 },
            ]}
          >
            <Text style={[styles.label, { color: colors.ink }]}>{t('mobile.add.action')}</Text>
          </Pressable>
        </View>
      </InputAccessoryView>
      {picking && (
        <DatePickSheet
          client={client}
          userId={userId}
          title={title || t('todo.add')}
          date={date}
          today={today}
          weekStart={weekStart}
          timeZone={timeZone}
          onSelect={setDate}
          onClose={() => {
            setPicking(false);
            pickingRef.current = false;
            input.current?.focus();
          }}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { paddingHorizontal: m.space.lg },
  row: {
    minHeight: m.height.field,
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkSpace: { width: m.height.touch, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: m.height.field,
    borderBottomWidth: m.selectionRing,
    padding: 0,
    fontFamily: m.fontFamily,
    fontSize: m.type.body,
  },
  accessory: {
    minHeight: m.space.page,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: m.border,
    paddingHorizontal: m.space.lg,
    gap: m.space.sm,
  },
  date: {
    flex: 1,
    minHeight: m.height.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: m.space.md,
  },
  action: {
    minHeight: m.height.touch,
    minWidth: m.height.touch,
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: { fontFamily: m.fontExtraBold, fontSize: m.type.button },
});

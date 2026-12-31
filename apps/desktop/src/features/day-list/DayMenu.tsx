import { SocialIcon } from '../social/Icons';
import { t } from '@nodii/i18n';
import { useEffect, useId, useRef, useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Popover from '@radix-ui/react-popover';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import {
  addDays,
  buildDay,
  keyBetween,
  lastSortKey,
  monthKeyOf,
  type DayItem,
  type Goal,
  type Profile,
} from '@nodii/core';
import {
  assertOnline,
  listRoutines,
  monthRoutineLogsOptions,
  monthTodosOptions,
  queryKeys,
  useBulkDeleteTodos,
  useBulkMoveTodos,
  type NodiiClient,
  type TodoRecord,
  type TodoMove,
} from '@nodii/api';
import { toast } from 'sonner';
import { Button } from '../../components/ui/button';
import { Sheet } from '../../components/ui/sheet';
import { useConnectivity } from '../../lib/connectivity';
import { notifyError } from '../../lib/notify-error';
import { useUIStore } from '../../stores/ui';
import { formatCalendarDate } from '../calendar/CalendarGrid';
import { TodoDatePicker } from './TodoDatePicker';

/**
 * 날짜별 미완료 할 일만 대상으로 가져오기·이동·삭제와 실행 취소를 제공한다 (TODO-10~12).
 * 가져오기는 고른 지난 날짜 하루의 미완료 할 일을 오늘로 옮긴다(요구사항 TODO-10 v2.1).
 * 비활성 이유는 메뉴에 적지 않고 접근성 설명으로만 둔다.
 */
export function DayMenu({
  client,
  profile,
  goals,
  items,
  todos,
  ready,
  sliders = false,
}: {
  client: NodiiClient;
  profile: Profile;
  goals: Goal[];
  items: DayItem[];
  todos: TodoRecord[];
  ready: boolean;
  sliders?: boolean;
}) {
  const { selectedDate, today } = useUIStore();
  const cache = useQueryClient();
  const online = useConnectivity();
  const writes = useIsMutating({ mutationKey: ['write'] });
  const move = useBulkMoveTodos(client, profile.weekStart, { onError: notifyError });
  const remove = useBulkDeleteTodos(client, profile.weekStart, { onError: notifyError });
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState<'move' | 'import' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [month, setMonth] = useState(monthKeyOf(selectedDate));
  const more = useRef<HTMLButtonElement>(null);
  const id = useId();
  const visibleIds = new Set(items.flatMap((item) => (item.kind === 'todo' ? [item.todo.id] : [])));
  const targets = todos.filter(
    (todo) =>
      visibleIds.has(todo.id) && todo.date === selectedDate && !todo.isDone && !todo.deletedAt,
  );
  const reason = !online
    ? t('sync.offline')
    : writes || preparing
      ? t('day.menu.busy')
      : !ready
        ? t('day.menu.loading')
        : '';
  const importReason = reason || (selectedDate !== today ? t('day.menu.todayOnly') : '');
  const targetReason = reason || (!targets.length ? t('day.menu.noIncomplete') : '');
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (!(event.target instanceof Element && event.target.closest('[role="menu"]')))
        setOpen(false);
    };
    window.addEventListener('scroll', close, true);
    return () => window.removeEventListener('scroll', close, true);
  }, [open]);

  function moveWithUndo(originals: TodoRecord[], moves: TodoMove[], date: string, message: string) {
    const request = move.mutateAsync({ todos: originals, moves, date });
    const toastId = toast(message, {
      duration: 5000,
      action: {
        label: t('todo.undo'),
        onClick: () => {
          void request
            .then(async () => {
              // 가져오기는 원래 날짜별로 원자적으로 복원하며 실패한 묶음은 다시 시도할 수 있다.
              for (const originalDate of new Set(originals.map((todo) => todo.date))) {
                const group = originals.filter((todo) => todo.date === originalDate);
                await move
                  .mutateAsync({
                    todos: group.map((todo) => ({
                      ...todo,
                      date,
                      sortKey: moves.find((m) => m.id === todo.id)!.sort_key,
                    })),
                    moves: group.map((todo) => ({ id: todo.id, sort_key: todo.sortKey })),
                    date: originalDate,
                  })
                  .catch(() => {
                    /* 공통 오류 토스트 */
                  });
              }
            })
            .catch(() => {
              /* 공통 오류 토스트 */
            });
        },
      },
    });
    void request.catch(() => toast.dismiss(toastId));
  }
  function moveTo(date: string) {
    if (date === selectedDate || targetReason) return;
    void relocate(targets, date, (count) =>
      t('day.menu.moved', { count, date: formatCalendarDate(date) }),
    );
  }
  /** 고른 지난 날짜의 미완료 할 일을 읽어 오늘 각 목표 맨 아래로 가져온다. 보관한 목표는 뺀다. */
  async function importFrom(source: string) {
    if (importReason || source >= today) return;
    let originals: TodoRecord[];
    setPreparing(true);
    try {
      assertOnline();
      const rows = await cache.fetchQuery(
        monthTodosOptions(client, profile.id, monthKeyOf(source), profile.weekStart),
      );
      const open = new Set(goals.filter((goal) => !goal.archivedAt).map((goal) => goal.id));
      originals = rows.filter(
        (row) => row.date === source && !row.isDone && !row.deletedAt && open.has(row.goalId),
      );
    } catch (error) {
      notifyError(error, () => {
        void importFrom(source);
      });
      return;
    } finally {
      setPreparing(false);
    }
    if (!originals.length) {
      toast(t('day.menu.importEmpty'));
      return;
    }
    await relocate(originals, today, (count) => t('day.menu.imported', { count }));
  }
  /** 묶음을 한 날짜의 각 목표 맨 아래로 옮기고 실행 취소를 붙인다 (TODO-10·11). */
  async function relocate(
    originals: TodoRecord[],
    date: string,
    message: (count: number) => string,
  ) {
    setPreparing(true);
    try {
      assertOnline();
      const [target, routines, logs] = await Promise.all([
        cache.fetchQuery(
          monthTodosOptions(client, profile.id, monthKeyOf(date), profile.weekStart),
        ),
        cache.fetchQuery({
          queryKey: queryKeys.routines(),
          queryFn: ({ signal }) => listRoutines(client, profile.id, signal),
          staleTime: 30_000,
        }),
        cache.fetchQuery(
          monthRoutineLogsOptions(client, profile.id, monthKeyOf(date), profile.weekStart),
        ),
      ]);
      assertOnline();
      if (cache.isMutating({ mutationKey: ['write'] })) throw new Error('write_in_progress');
      // 대상 날짜 조회 중 완료·삭제·이동된 항목을 오래된 스냅샷으로 옮기지 않는다.
      const latest = cache.getQueryData<TodoRecord[]>(
        queryKeys.todos(monthKeyOf(originals[0]!.date)),
      );
      if (
        !originals.every((todo) =>
          latest?.some(
            (row) =>
              row.id === todo.id &&
              row.date === todo.date &&
              !row.isDone &&
              !row.deletedAt &&
              row.sortKey === todo.sortKey,
          ),
        )
      ) {
        throw new Error('todos_changed_while_preparing');
      }
      const groups = buildDay({
        date,
        goals,
        todos: target,
        routines,
        logs,
        timeZone: profile.timezone,
      });
      const tails = new Map(groups.map((group) => [group.goal.id, lastSortKey(group.items)]));
      const moves = [...originals]
        .sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0))
        .map((todo) => {
          const sort_key = keyBetween(tails.get(todo.goalId) ?? null, null);
          tails.set(todo.goalId, sort_key);
          return { id: todo.id, sort_key };
        });
      moveWithUndo(originals, moves, date, message(originals.length));
    } catch (error) {
      notifyError(error, () => {
        void relocate(originals, date, message);
      });
    } finally {
      setPreparing(false);
    }
  }
  function deleteTodos() {
    if (targetReason) return;
    const originals = targets;
    setConfirm(false);
    requestAnimationFrame(() => more.current?.focus());
    const request = remove.mutateAsync({ todos: originals });
    const toastId = toast(t('day.menu.deleted', { count: originals.length }), {
      duration: 5000,
      action: {
        label: t('todo.undo'),
        onClick: () => {
          void request
            .then((saved) => remove.mutate({ todos: saved, restore: true }))
            .catch(() => {
              /* 공통 오류 토스트 */
            });
        },
      },
    });
    void request.catch(() => toast.dismiss(toastId));
  }
  return (
    <>
      <Popover.Root open={!!picker} onOpenChange={(next) => !next && setPicker(null)}>
        <DropdownMenu.Root open={open} onOpenChange={setOpen}>
          <Popover.Anchor asChild>
            <DropdownMenu.Trigger asChild>
              <Button ref={more} variant="ghost" aria-label={t('day.menu.open')}>
                {sliders ? <SocialIcon name="sliders" size={18} /> : '⋯'}
              </Button>
            </DropdownMenu.Trigger>
          </Popover.Anchor>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="todo-menu day-menu"
              align="end"
              sideOffset={4}
              collisionPadding={8}
              aria-label={t('day.menu.open')}
              onCloseAutoFocus={(event) => {
                if (picker || confirm) event.preventDefault();
                if (confirm)
                  requestAnimationFrame(() =>
                    document
                      .querySelector<HTMLButtonElement>('[role="alertdialog"] [data-initial-focus]')
                      ?.focus(),
                  );
              }}
            >
              <DropdownMenu.Item
                className="todo-menu-item"
                disabled={!!importReason}
                aria-description={importReason || undefined}
                onSelect={() => {
                  setMonth(monthKeyOf(addDays(today, -1)));
                  setPicker('import');
                }}
              >
                {t('day.menu.import')}
              </DropdownMenu.Item>
              <DropdownMenu.Item
                className="todo-menu-item"
                disabled={!!targetReason}
                aria-description={targetReason || undefined}
                onSelect={() => {
                  setMonth(monthKeyOf(selectedDate));
                  setPicker('move');
                }}
              >
                {t('day.menu.move')}
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="todo-menu-separator" />
              <DropdownMenu.Item
                className="todo-menu-item danger-text"
                disabled={!!targetReason}
                aria-description={targetReason || undefined}
                onSelect={() => setConfirm(true)}
              >
                {t('day.menu.delete')}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        {picker === 'import' ? (
          <TodoDatePicker
            month={month}
            selectedDate={addDays(today, -1)}
            today={today}
            weekStart={profile.weekStart}
            help={t('day.menu.importPick')}
            label={t('day.menu.importPick')}
            isDisabled={(date) => date >= today}
            onMonthChange={setMonth}
            onSelect={(date) => {
              setPicker(null);
              void importFrom(date);
            }}
            onReturnFocus={() => more.current?.focus()}
          />
        ) : (
          <TodoDatePicker
            month={month}
            selectedDate={selectedDate}
            today={today}
            weekStart={profile.weekStart}
            onMonthChange={setMonth}
            onSelect={(date) => {
              setPicker(null);
              moveTo(date);
            }}
            onReturnFocus={() => more.current?.focus()}
          />
        )}
      </Popover.Root>
      {confirm && (
        <Sheet
          role="alertdialog"
          className="routine-modal"
          labelledBy={`${id}-title`}
          describedBy={`${id}-description`}
          onClose={() => {
            setConfirm(false);
            requestAnimationFrame(() => more.current?.focus());
          }}
        >
          <h2 id={`${id}-title`}>{t('day.menu.delete.confirm', { count: targets.length })}</h2>
          <p id={`${id}-description`} className="supporting">
            {t('day.menu.delete.description')}
          </p>
          <div className="routine-actions">
            <Button
              variant="outline"
              data-initial-focus
              onClick={() => {
                setConfirm(false);
                requestAnimationFrame(() => more.current?.focus());
              }}
            >
              {t('mobile.add.cancel')}
            </Button>
            <Button className="routine-danger" disabled={!!targetReason} onClick={deleteTodos}>
              {t('todo.action.delete')}
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

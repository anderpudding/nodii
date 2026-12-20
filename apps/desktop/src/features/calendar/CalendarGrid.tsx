import { formatISODate, t } from '@nodii/i18n';
import { weekdayShort } from '../../lib/weekday';
import { useId, useRef, useState } from 'react';
import { addDays, monthGridRange, monthKeyOf, weekdayOf, type DaySummary } from '@nodii/core';
import { adjacentMonthKey } from '@nodii/api';
import { CalendarStamp } from './CalendarStamp';
import { Button } from '../../components/ui/button';
import { CalendarChevron } from '../../components/ui/icons';
import { useTrackpadPaging } from './use-trackpad-paging';

/** 표시만 UTC로 고정해 저장 날짜가 시간대로 밀리지 않게 한다. */
export function formatCalendarDate(
  date: string,
  options: Intl.DateTimeFormatOptions = { month: 'long', day: 'numeric' },
) {
  return formatISODate(date, options);
}
interface CalendarProps {
  month: string;
  monthTitleAction?: boolean;
  week?: { start: string; onChange: (date: string) => void };
  selectedDate: string;
  today: string;
  weekStart: 0 | 1;
  summary?: Map<string, DaySummary>;
  stampColors?: Map<string, string[]>;
  onMonthChange: (month: string) => void;
  onSelect: (date: string) => void;
  /** 고를 수 없는 날(예: 가져오기의 오늘·앞날). 방향키 이동은 그대로 두고 선택만 막는다. */
  isDisabled?: (date: string) => boolean;
}
/** 월간 보기와 날짜 선택이 이번 달 날짜와 방향키 탐색을 공유한다 (CAL-01~05). */
export function CalendarGrid({
  month,
  monthTitleAction = false,
  week,
  selectedDate,
  today,
  weekStart,
  summary,
  stampColors,
  onMonthChange,
  onSelect,
  isDisabled,
}: CalendarProps) {
  const headingId = useId();
  const grid = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  useTrackpadPaging(root, grid, week ? week.start : month, (direction) =>
    week
      ? week.onChange(addDays(week.start, direction * 7))
      : onMonthChange(adjacentMonthKey(month, direction)),
  );
  const [focused, setFocused] = useState(selectedDate);
  const days = week
    ? Array.from({ length: 7 }, (_, i) => addDays(week.start, i))
    : monthGridRange(month, weekStart).days;
  const isVisible = (date: string) => (week ? days.includes(date) : date.startsWith(month));
  const tabDate = isVisible(focused)
    ? focused
    : isVisible(selectedDate)
      ? selectedDate
      : days.find(isVisible)!;
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  ).filter((dates) => dates.some(isVisible));
  const weekdays = Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7);
  const title = formatCalendarDate(`${month}-01`, { year: 'numeric', month: 'long' });
  const goToday = () => {
    if (week) week.onChange(today);
    else onMonthChange(monthKeyOf(today));
    onSelect(today);
  };
  return (
    <div ref={root} className="month-calendar">
      <div className="calendar-header">
        <h2 id={headingId}>
          {monthTitleAction ? (
            <button
              type="button"
              className="calendar-month-title"
              onClick={goToday}
              aria-label={t('calendar.monthToday', { month: title })}
              title={t('calendar.goToday')}
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h2>
        <div
          className={week ? 'calendar-navigation' : 'calendar-navigation calendar-navigation-month'}
        >
          <Button
            variant="ghost"
            className={week ? undefined : 'calendar-month-arrow'}
            aria-label={week ? t('calendar.previousWeek') : t('calendar.previousMonth')}
            onClick={() =>
              week
                ? week.onChange(addDays(week.start, -7))
                : onMonthChange(adjacentMonthKey(month, -1))
            }
          >
            {week ? '‹' : <CalendarChevron previous />}
          </Button>
          <Button
            variant="ghost"
            className={week ? undefined : 'calendar-month-arrow'}
            aria-label={week ? t('calendar.nextWeek') : t('calendar.nextMonth')}
            onClick={() =>
              week
                ? week.onChange(addDays(week.start, 7))
                : onMonthChange(adjacentMonthKey(month, 1))
            }
          >
            {week ? '›' : <CalendarChevron />}
          </Button>
          {!monthTitleAction && (
            <Button variant="outline" onClick={goToday}>
              {t('day.today')}
            </Button>
          )}
        </div>
      </div>
      <div ref={grid} role="grid" aria-labelledby={headingId} className="calendar-grid">
        <div role="row" className="calendar-week">
          {weekdays.map((day) => (
            <div role="columnheader" className={`calendar-weekday weekday-${day}`} key={day}>
              {weekdayShort(day)}
            </div>
          ))}
        </div>
        {weeks.map((dates) => {
          const firstColumn = dates.findIndex(isVisible);
          const lastColumn = firstColumn + dates.filter(isVisible).length - 1;
          return (
            <div role="row" className="calendar-week" key={dates[0]}>
              {dates.map((date, column) => {
                if (!isVisible(date)) return <div key={date} aria-hidden="true" />;
                const counts = summary?.get(date);
                const completed = !!counts?.total && counts.remaining === 0;
                const formattedDate = formatCalendarDate(date, {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                });
                const blocked = !!isDisabled?.(date);
                const label = counts?.total
                  ? completed
                    ? t('calendar.done', { date: formattedDate })
                    : t('calendar.remainingTodos', { date: formattedDate, count: counts.remaining })
                  : formattedDate;
                return (
                  <div
                    role="gridcell"
                    aria-colindex={column + 1}
                    aria-selected={date === selectedDate}
                    key={date}
                  >
                    <button
                      type="button"
                      data-date={date}
                      className={`calendar-cell weekday-${weekdayOf(date)}${monthKeyOf(date) !== month ? ' calendar-outside' : ''}`}
                      aria-label={label}
                      aria-current={date === today ? 'date' : undefined}
                      aria-disabled={blocked || undefined}
                      data-disabled={blocked || undefined}
                      tabIndex={date === tabDate ? 0 : -1}
                      onFocus={() => setFocused(date)}
                      onClick={() => {
                        if (!blocked) onSelect(date);
                      }}
                      onKeyDown={(event) => {
                        const offset = {
                          ArrowLeft: -1,
                          ArrowRight: 1,
                          ArrowUp: -7,
                          ArrowDown: 7,
                          Home: firstColumn - column,
                          End: lastColumn - column,
                        }[event.key];
                        if (offset === undefined) return;
                        event.preventDefault();
                        event.stopPropagation();
                        const next = addDays(date, offset);
                        if (!week && !isVisible(next)) return;
                        setFocused(next);
                        if (week && !isVisible(next)) week.onChange(next);
                        requestAnimationFrame(() =>
                          grid.current
                            ?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)
                            ?.focus(),
                        );
                      }}
                    >
                      <CalendarStamp
                        summary={counts}
                        future={date > today}
                        today={date === today}
                        colors={stampColors?.get(date)}
                      />
                      <span
                        className={`calendar-number${date === selectedDate ? ' date-selected' : date === today ? ' date-today' : ''}`}
                        aria-hidden="true"
                      >
                        {Number(date.slice(8))}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

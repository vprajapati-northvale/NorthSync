import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Task } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { getTodayDateKey, isTaskOverdue } from '@/src/lib/utils';

interface TaskCalendarProps {
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TaskCalendar({ tasks, onSelectTask }: TaskCalendarProps) {
  const { state, getCompany } = useStore();
  const todayKey = getTodayDateKey(state.settings.timezone);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = todayKey.split('-').map(Number);
    return { year: y, month: m - 1 };
  });

  const { cells, monthLabel } = useMemo(() => {
    const firstDay = new Date(Date.UTC(cursor.year, cursor.month, 1));
    const startWeekday = firstDay.getUTCDay();
    const daysInMonth = new Date(Date.UTC(cursor.year, cursor.month + 1, 0)).getUTCDate();
    const label = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(firstDay);

    const grid: Array<{ dateKey: string | null; day: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) grid.push({ dateKey: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(cursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      grid.push({ dateKey: `${cursor.year}-${mm}-${dd}`, day: d });
    }
    while (grid.length % 7 !== 0) grid.push({ dateKey: null, day: null });

    return { cells: grid, monthLabel: label };
  }, [cursor]);

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    tasks.forEach((t) => {
      if (!t.deadline) return;
      const list = map.get(t.deadline) || [];
      list.push(t);
      map.set(t.deadline, list);
    });
    return map;
  }, [tasks]);

  const prevMonth = () => {
    setCursor((c) => (c.month === 0 ? { year: c.year - 1, month: 11 } : { year: c.year, month: c.month - 1 }));
  };
  const nextMonth = () => {
    setCursor((c) => (c.month === 11 ? { year: c.year + 1, month: 0 } : { year: c.year, month: c.month + 1 }));
  };
  const goToday = () => {
    const [y, m] = todayKey.split('-').map(Number);
    setCursor({ year: y, month: m - 1 });
  };

  return (
    <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#F0F1F6] px-4 py-3 dark:border-[#212533]">
        <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">{monthLabel}</h3>
        <div className="flex items-center gap-1.5">
          <button
            onClick={goToday}
            className="rounded-lg border border-[#E6E7EF] px-2.5 py-1 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] dark:hover:bg-[#1E2230] cursor-pointer"
          >
            Today
          </button>
          <button
            onClick={prevMonth}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E7EF] text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] dark:hover:bg-[#1E2230] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={nextMonth}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#E6E7EF] text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] dark:hover:bg-[#1E2230] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Day labels */}
      <div className="grid grid-cols-7 border-b border-[#ECEEF4] bg-[#FAFBFD] dark:border-[#212533] dark:bg-[#181B25]">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-2 text-center text-[11px] font-medium text-[#6E778B] dark:text-[#8E96AA]">
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-[#F0F1F6] dark:divide-[#202432]">
        {cells.map((cell, i) => {
          const isToday = cell.dateKey === todayKey;
          const dayTasks = cell.dateKey ? tasksByDate.get(cell.dateKey) || [] : [];
          return (
            <div
              key={i}
              className={`min-h-[108px] p-1.5 sm:p-2 ${
                cell.dateKey ? 'bg-white dark:bg-[#151821]' : 'bg-[#FAFBFD] dark:bg-[#12141C]'
              }`}
            >
              {cell.day && (
                <>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                        isToday
                          ? 'bg-[#624CD4] font-semibold text-white'
                          : 'text-[#4B5565] dark:text-[#CBD5E1]'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="text-[10px] text-[#8B93A7] tabular-nums">{dayTasks.length}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayTasks.slice(0, 3).map((t) => {
                      const comp = getCompany(t.companyId);
                      const overdue = isTaskOverdue(t, state.settings.timezone);
                      return (
                        <button
                          key={t.id}
                          onClick={() => onSelectTask(t.id)}
                          className={`flex w-full items-center gap-1 rounded-md border px-1.5 py-1 text-left text-[10px] font-medium transition-colors cursor-pointer ${
                            overdue
                              ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                              : 'border-[#E6E7EF] bg-[#FAFBFD] text-[#171923] hover:border-[#7661E2]/50 dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]'
                          }`}
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: overdue ? '#EF4444' : comp?.color || '#7661E2' }}
                          />
                          <span className="truncate">{t.title}</span>
                        </button>
                      );
                    })}
                    {dayTasks.length > 3 && (
                      <p className="px-1 text-[10px] font-medium text-[#7B8396]">+{dayTasks.length - 3} more</p>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

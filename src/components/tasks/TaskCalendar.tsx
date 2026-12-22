import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Task } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { diffDaysBetween, getTodayDateKey, isTaskOverdue, offsetDateKey } from '@/src/lib/utils';

interface TaskCalendarProps {
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TaskCalendar({ tasks, onSelectTask }: TaskCalendarProps) {
  const { state, getCompany, updateTask } = useStore();
  const todayKey = getTodayDateKey(state.settings.timezone);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = todayKey.split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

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

  const handleDropOnDate = (e: React.DragEvent, targetDate: string) => {
    e.preventDefault();
    const taskId = e.dataTransfer.getData('text/plain') || draggedTaskId;
    setDragOverDate(null);
    setDraggedTaskId(null);
    if (!taskId) return;
    const task = tasks.find((t) => t.id === taskId) || state.tasks.find((t) => t.id === taskId);
    if (!task || task.deadline === targetDate) return;

    const deltaDays = diffDaysBetween(task.deadline, targetDate);
    const nextStart = task.startDate ? offsetDateKey(deltaDays, task.startDate) : targetDate;
    const safeStart = nextStart <= targetDate ? nextStart : targetDate;
    updateTask(task.id, { startDate: safeStart, deadline: targetDate }, 'Rescheduled on Calendar');
  };

  return (
    <div className="overflow-hidden rounded-xl border border-[#ECEEF2] bg-white dark:border-[#1B1D24] dark:bg-[#111216]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEEF2] px-4 py-3 dark:border-[#1B1D24]">
        <div className="flex items-center gap-3">
          <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">{monthLabel}</h3>
          <span className="hidden text-[11px] text-[#8A909E] sm:inline">Drag tasks onto any day to reschedule</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            onClick={goToday}
            className="rounded-lg border border-[#ECEEF2] px-2.5 py-1 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6F8] dark:border-[#1F222C] dark:text-[#CBD5E1] dark:hover:bg-[#181A22] cursor-pointer"
          >
            Today
          </button>
          <button
            onClick={prevMonth}
            aria-label="Previous month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#ECEEF2] text-[#4B5565] hover:bg-[#F5F6F8] dark:border-[#1F222C] dark:text-[#CBD5E1] dark:hover:bg-[#181A22] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            onClick={nextMonth}
            aria-label="Next month"
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#ECEEF2] text-[#4B5565] hover:bg-[#F5F6F8] dark:border-[#1F222C] dark:text-[#CBD5E1] dark:hover:bg-[#181A22] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Day labels */}
      <div className="grid grid-cols-7 border-b border-[#ECEEF2] bg-[#FAFAFB] dark:border-[#1B1D24] dark:bg-[#0C0D10]">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="py-2 text-center text-[11px] font-medium text-[#8A909E]">
            {wd}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7 divide-x divide-y divide-[#F0F1F5] dark:divide-[#191B22]">
        {cells.map((cell, i) => {
          const isToday = cell.dateKey === todayKey;
          const isDropTarget = Boolean(cell.dateKey && dragOverDate === cell.dateKey && draggedTaskId);
          const dayTasks = cell.dateKey ? tasksByDate.get(cell.dateKey) || [] : [];
          return (
            <div
              key={i}
              onDragOver={
                cell.dateKey
                  ? (e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverDate !== cell.dateKey) setDragOverDate(cell.dateKey);
                    }
                  : undefined
              }
              onDragLeave={
                cell.dateKey
                  ? () => {
                      if (dragOverDate === cell.dateKey) setDragOverDate(null);
                    }
                  : undefined
              }
              onDrop={cell.dateKey ? (e) => handleDropOnDate(e, cell.dateKey!) : undefined}
              className={`min-h-[108px] p-1.5 transition-colors sm:p-2 ${
                !cell.dateKey
                  ? 'bg-[#FAFAFB] dark:bg-[#0C0D10]'
                  : isDropTarget
                    ? 'bg-[#F4F2FE]/80 ring-1 ring-inset ring-[#624CD4]/50 dark:bg-[#624CD4]/12'
                    : 'bg-white dark:bg-[#111216]'
              }`}
            >
              {cell.day && (
                <>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium tabular-nums ${
                        isToday
                          ? 'bg-[#14151A] font-semibold text-white dark:bg-[#EDEEF2] dark:text-[#111216]'
                          : 'text-[#6B7280] dark:text-[#9CA3B2]'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {dayTasks.length > 0 && (
                      <span className="text-[10px] text-[#9AA0B0] tabular-nums">{dayTasks.length}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayTasks.slice(0, 3).map((t) => {
                      const comp = getCompany(t.companyId);
                      const overdue = isTaskOverdue(t, state.settings.timezone);
                      const isDragging = draggedTaskId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          draggable
                          onDragStart={(e) => {
                            e.dataTransfer.setData('text/plain', t.id);
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggedTaskId(t.id);
                          }}
                          onDragEnd={() => {
                            setDraggedTaskId(null);
                            setDragOverDate(null);
                          }}
                          onClick={() => onSelectTask(t.id)}
                          title={`${t.code}: ${t.title} — drag to reschedule`}
                          className={`flex w-full items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-[10px] font-medium transition-all cursor-grab active:cursor-grabbing ${
                            isDragging
                              ? 'opacity-40'
                              : overdue
                                ? 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-100/70 dark:border-red-500/30 dark:bg-red-500/12 dark:text-red-300'
                                : 'border-[#ECEEF2] bg-[#FAFAFB] text-[#14151A] hover:border-[#C5C9D6] dark:border-[#1E2028] dark:bg-[#161820] dark:text-[#EDEEF2]'
                          }`}
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: overdue ? '#EF4444' : comp?.color || '#624CD4' }}
                          />
                          <span className="truncate">{t.title}</span>
                        </button>
                      );
                    })}
                    {dayTasks.length > 3 && (
                      <p className="px-1 text-[10px] font-medium text-[#8A909E]">+{dayTasks.length - 3} more</p>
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

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GanttChartSquare, Layers } from 'lucide-react';
import { Task } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  diffDaysBetween,
  formatShortDate,
  getTaskSubtaskProgress,
  getTodayDateKey,
  offsetDateKey,
  STATUS_META,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, EmptyState } from '@/src/components/ui/Primitives';

interface TaskGanttRoadmapProps {
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
}

type DragMode = 'move' | 'resize-left' | 'resize-right';

interface DragState {
  taskId: string;
  mode: DragMode;
  originX: number;
  origStart: string;
  origEnd: string;
  dayDelta: number;
  moved: boolean;
}

function getEffectiveRange(task: Task, todayKey: string): { start: string; end: string } {
  const start = task.startDate || task.deadline || todayKey;
  const end = task.deadline || task.startDate || todayKey;
  if (end < start) return { start: end, end: start };
  return { start, end };
}

function formatDayHeader(dateKey: string): { weekday: string; day: string; month: string; isWeekend: boolean } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(dt);
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(dt);
  const dow = dt.getUTCDay();
  return {
    weekday,
    day: String(d),
    month,
    isWeekend: dow === 0 || dow === 6,
  };
}

export function TaskGanttRoadmap({ tasks, onSelectTask }: TaskGanttRoadmapProps) {
  const { state, getCompany, getEmployee, updateTask } = useStore();
  const tz = state.settings.timezone;
  const todayKey = getTodayDateKey(tz);

  const [zoomDays, setZoomDays] = useState<14 | 28>(14);
  const [groupByCompany, setGroupByCompany] = useState(true);
  const [windowStart, setWindowStart] = useState<string>(() => offsetDateKey(-3, todayKey));
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);

  const dayWidth = zoomDays === 14 ? 58 : 38;
  const timelineWidth = zoomDays * dayWidth;

  const days = useMemo(
    () => Array.from({ length: zoomDays }, (_, i) => offsetDateKey(i, windowStart)),
    [windowStart, zoomDays]
  );

  const sortedTasks = useMemo(() => {
    return [...tasks].sort((a, b) => {
      const ra = getEffectiveRange(a, todayKey);
      const rb = getEffectiveRange(b, todayKey);
      if (ra.start !== rb.start) return ra.start.localeCompare(rb.start);
      return a.code.localeCompare(b.code);
    });
  }, [tasks, todayKey]);

  const companyIdsInTasks = useMemo(
    () => Array.from(new Set(sortedTasks.map((t) => t.companyId))),
    [sortedTasks]
  );
  const showGroupToggle = companyIdsInTasks.length > 1;
  const activeGrouping = groupByCompany && showGroupToggle;

  const displayRows = useMemo(() => {
    if (!activeGrouping) {
      return sortedTasks.map((task) => ({ kind: 'task' as const, task }));
    }
    const rows: Array<
      | { kind: 'group'; companyId: string; count: number }
      | { kind: 'task'; task: Task }
    > = [];
    const grouped = new Map<string, Task[]>();
    sortedTasks.forEach((task) => {
      const list = grouped.get(task.companyId) || [];
      list.push(task);
      grouped.set(task.companyId, list);
    });
    grouped.forEach((list, companyId) => {
      rows.push({ kind: 'group', companyId, count: list.length });
      list.forEach((task) => rows.push({ kind: 'task', task }));
    });
    return rows;
  }, [activeGrouping, sortedTasks]);

  const computePreviewRange = (ds: DragState): { start: string; end: string } => {
    if (ds.mode === 'move') {
      return {
        start: offsetDateKey(ds.dayDelta, ds.origStart),
        end: offsetDateKey(ds.dayDelta, ds.origEnd),
      };
    }
    if (ds.mode === 'resize-left') {
      const candidate = offsetDateKey(ds.dayDelta, ds.origStart);
      return {
        start: candidate <= ds.origEnd ? candidate : ds.origEnd,
        end: ds.origEnd,
      };
    }
    const candidate = offsetDateKey(ds.dayDelta, ds.origEnd);
    return {
      start: ds.origStart,
      end: candidate >= ds.origStart ? candidate : ds.origStart,
    };
  };

  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dx = e.clientX - current.originX;
      const moved = current.moved || Math.abs(dx) > 4;
      const delta = Math.round(dx / dayWidth);
      if (delta === current.dayDelta && moved === current.moved) return;
      const next: DragState = { ...current, dayDelta: delta, moved };
      dragRef.current = next;
      setDragState(next);
    };

    const handlePointerUp = () => {
      const current = dragRef.current;
      dragRef.current = null;
      setDragState(null);
      if (!current) return;

      if (!current.moved || current.dayDelta === 0) {
        if (!current.moved && current.mode === 'move') {
          onSelectTask(current.taskId);
        }
        return;
      }

      const nextRange = computePreviewRange(current);
      if (nextRange.start !== current.origStart || nextRange.end !== current.origEnd) {
        updateTask(
          current.taskId,
          { startDate: nextRange.start, deadline: nextRange.end },
          'Rescheduled on Gantt roadmap'
        );
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [dragState !== null, dayWidth, onSelectTask, updateTask]);

  const beginDrag = (e: React.PointerEvent, task: Task, mode: DragMode) => {
    e.stopPropagation();
    e.preventDefault();
    const range = getEffectiveRange(task, todayKey);
    const next: DragState = {
      taskId: task.id,
      mode,
      originX: e.clientX,
      origStart: range.start,
      origEnd: range.end,
      dayDelta: 0,
      moved: false,
    };
    dragRef.current = next;
    setDragState(next);
  };

  const todayIndex = diffDaysBetween(windowStart, todayKey);
  const showTodayLine = todayIndex >= 0 && todayIndex < zoomDays;

  const shiftStep = zoomDays === 14 ? 7 : 14;
  const monthLabel = useMemo(() => {
    const first = formatDayHeader(days[0]).month;
    const last = formatDayHeader(days[days.length - 1]).month;
    const year = days[days.length - 1].slice(0, 4);
    return first === last ? `${first} ${year}` : `${first} – ${last} ${year}`;
  }, [days]);

  if (sortedTasks.length === 0) {
    return (
      <EmptyState
        icon={GanttChartSquare}
        title="No tasks to plot on the roadmap"
        description="Adjust your active filters or create a task with start and due dates to schedule it here."
      />
    );
  }

  return (
    <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEEF4] px-4 py-3 dark:border-[#232836]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWindowStart((prev) => offsetDateKey(-shiftStep, prev))}
            className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] p-1.5 text-[#4B5565] hover:bg-[#F0F1F7] dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#CBD5E1] cursor-pointer"
            aria-label="Previous range"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setWindowStart(offsetDateKey(-3, todayKey))}
            className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold text-[#171923] hover:bg-[#F0F1F7] dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4] cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setWindowStart((prev) => offsetDateKey(shiftStep, prev))}
            className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] p-1.5 text-[#4B5565] hover:bg-[#F0F1F7] dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#CBD5E1] cursor-pointer"
            aria-label="Next range"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-2 font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
            {monthLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="hidden text-[11px] text-[#7B8396] md:inline dark:text-[#8E96AA]">
            Drag bars to reschedule · Drag edges to resize
          </span>
          {showGroupToggle && (
            <button
              type="button"
              onClick={() => setGroupByCompany((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                activeGrouping
                  ? 'border-[#7661E2]/45 bg-[#F4F2FE] text-[#4F3BB8] dark:border-[#7661E2]/50 dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                  : 'border-[#E6E7EF] bg-[#FAFBFD] text-[#606A7E] hover:text-[#171923] dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#9AA3B5]'
              }`}
            >
              <Layers className="h-3 w-3" />
              By company
            </button>
          )}
          <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-0.5 dark:bg-[#1A1E29]">
            {([14, 28] as const).map((z) => (
              <button
                key={z}
                type="button"
                onClick={() => setZoomDays(z)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  zoomDays === z
                    ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                    : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
                }`}
              >
                {z === 14 ? '2 Weeks' : '4 Weeks'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Gantt Grid */}
      <div className="custom-scrollbar overflow-x-auto select-none">
        <div className="flex min-w-max">
          {/* Left Sticky Task Column */}
          <div className="sticky left-0 z-20 w-[230px] shrink-0 border-r border-[#E6E7EF] bg-white sm:w-[270px] dark:border-[#242938] dark:bg-[#151821]">
            <div className="flex h-[52px] items-end border-b border-[#ECEEF4] px-4 pb-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#7B8396] dark:border-[#232836]">
              Task ({sortedTasks.length})
            </div>
            <div>
              {displayRows.map((row) => {
                if (row.kind === 'group') {
                  const comp = getCompany(row.companyId);
                  return (
                    <div
                      key={`grp-${row.companyId}`}
                      className="flex h-8 items-center justify-between gap-2 border-b border-[#ECEEF4] bg-[#F7F8FC] px-4 dark:border-[#232836] dark:bg-[#191D29]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <CompanyMark company={comp} size="xs" />
                        <span className="truncate text-[11px] font-bold text-[#171923] dark:text-[#EEF0F4]">
                          {comp?.name || 'Workspace'}
                        </span>
                      </div>
                      <span className="text-[10px] font-medium text-[#7B8396] tabular-nums">{row.count}</span>
                    </div>
                  );
                }
                const task = row.task;
                const comp = getCompany(task.companyId);
                const owner = getEmployee(task.assignedToId);
                const stMeta = STATUS_META[task.status];
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => onSelectTask(task.id)}
                    className={`flex h-12 w-full items-center justify-between gap-2.5 border-b border-[#F2F3F7] px-4 text-left transition-colors hover:bg-[#FAFBFD] dark:border-[#1E2230] dark:hover:bg-[#191D28] cursor-pointer ${
                      task.archived ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {!activeGrouping && <CompanyMark company={comp} size="xs" />}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                          {task.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-[#7B8396]">
                          <span className="font-mono">{task.code}</span>
                          <span>·</span>
                          <span style={{ color: stMeta.dotColor }} className="font-medium">
                            {stMeta.shortLabel}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Avatar employee={owner} size="xs" />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Timeline Grid */}
          <div className="relative" style={{ width: `${timelineWidth}px` }}>
            {/* Day headers */}
            <div className="flex h-[52px] border-b border-[#ECEEF4] dark:border-[#232836]">
              {days.map((dKey) => {
                const meta = formatDayHeader(dKey);
                const isToday = dKey === todayKey;
                return (
                  <div
                    key={dKey}
                    style={{ width: `${dayWidth}px` }}
                    className={`flex shrink-0 flex-col items-center justify-center border-r border-[#F0F1F6] text-[10px] tabular-nums dark:border-[#1F2331] ${
                      isToday
                        ? 'bg-[#F4F2FE] text-[#4F3BB8] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                        : meta.isWeekend
                          ? 'bg-[#FAFBFD] text-[#9AA2B5] dark:bg-[#181B25]'
                          : 'text-[#647087] dark:text-[#9AA3B5]'
                    }`}
                  >
                    <span className="font-medium">{zoomDays === 28 ? meta.weekday[0] : meta.weekday}</span>
                    <span
                      className={`mt-0.5 font-display text-xs font-bold ${
                        isToday ? 'rounded-full bg-[#624CD4] px-1.5 py-0.5 text-white' : ''
                      }`}
                    >
                      {meta.day}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Rows + vertical grid */}
            <div className="relative">
              {/* Vertical day stripes */}
              <div className="pointer-events-none absolute inset-0 flex">
                {days.map((dKey) => {
                  const meta = formatDayHeader(dKey);
                  return (
                    <div
                      key={dKey}
                      style={{ width: `${dayWidth}px` }}
                      className={`shrink-0 border-r border-[#F2F3F7] dark:border-[#1E2230] ${
                        meta.isWeekend ? 'bg-[#FAFBFD]/70 dark:bg-[#171A23]/60' : ''
                      }`}
                    />
                  );
                })}
              </div>

              {/* Today vertical indicator line */}
              {showTodayLine && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 z-10 w-px bg-[#624CD4]/80"
                  style={{ left: `${(todayIndex + 0.5) * dayWidth}px` }}
                />
              )}

              {/* Task bars */}
              {displayRows.map((row) => {
                if (row.kind === 'group') {
                  return (
                    <div
                      key={`grp-lane-${row.companyId}`}
                      className="h-8 border-b border-[#ECEEF4] bg-[#F7F8FC]/85 dark:border-[#232836] dark:bg-[#191D29]/85"
                    />
                  );
                }
                const task = row.task;
                const comp = getCompany(task.companyId);
                const barColor = comp?.color || '#624CD4';
                const isDragging = dragState?.taskId === task.id;
                const range = isDragging && dragState ? computePreviewRange(dragState) : getEffectiveRange(task, todayKey);
                const progress = getTaskSubtaskProgress(task);

                const startOffset = diffDaysBetween(windowStart, range.start);
                const endOffset = diffDaysBetween(windowStart, range.end);

                const clampedStart = Math.max(0, startOffset);
                const clampedEnd = Math.min(zoomDays - 1, endOffset);
                const isVisible = endOffset >= 0 && startOffset < zoomDays;
                const leftPx = clampedStart * dayWidth + 3;
                const widthPx = Math.max(dayWidth - 6, (clampedEnd - clampedStart + 1) * dayWidth - 6);
                const clippedLeft = startOffset < 0;
                const clippedRight = endOffset >= zoomDays;

                return (
                  <div
                    key={task.id}
                    className="relative flex h-12 items-center border-b border-[#F2F3F7] dark:border-[#1E2230]"
                  >
                    {isVisible && (
                      <div
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectTask(task.id);
                          }
                        }}
                        onPointerDown={(e) => beginDrag(e, task, 'move')}
                        style={{
                          left: `${leftPx}px`,
                          width: `${widthPx}px`,
                          backgroundColor: `${barColor}1A`,
                          borderColor: isDragging ? barColor : `${barColor}66`,
                        }}
                        title={`${task.title} (${formatShortDate(range.start)} – ${formatShortDate(range.end)})`}
                        className={`group absolute top-2 flex h-8 items-center overflow-hidden rounded-lg border text-left transition-shadow ${
                          isDragging
                            ? 'z-30 cursor-grabbing shadow-md ring-2 ring-[#624CD4]/25'
                            : 'z-10 cursor-grab hover:shadow-xs'
                        } ${task.archived ? 'border-dashed opacity-60' : ''}`}
                      >
                        {/* Subtask progress fill */}
                        {progress.percent > 0 && (
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-0 opacity-20"
                            style={{ width: `${progress.percent}%`, backgroundColor: barColor }}
                          />
                        )}

                        {/* Left resize handle */}
                        {!clippedLeft && (
                          <div
                            onPointerDown={(e) => beginDrag(e, task, 'resize-left')}
                            className="absolute inset-y-0 left-0 z-20 flex w-2 cursor-ew-resize items-center justify-center opacity-0 group-hover:opacity-100"
                            aria-label="Resize start date"
                          >
                            <span className="h-3.5 w-0.5 rounded-full" style={{ backgroundColor: barColor }} />
                          </div>
                        )}

                        {/* Label */}
                        <div className="relative z-10 flex min-w-0 flex-1 items-center gap-1.5 px-2.5 text-[11px] font-semibold text-[#171923] dark:text-[#EEF0F4]">
                          {clippedLeft && <span className="text-[9px] opacity-60">◀</span>}
                          <span className="truncate">
                            {isDragging
                              ? `${formatShortDate(range.start)} – ${formatShortDate(range.end)}`
                              : task.title}
                          </span>
                          {!isDragging && progress.total > 0 && widthPx >= 110 && (
                            <span className="ml-auto shrink-0 font-mono text-[10px] font-medium opacity-70 tabular-nums">
                              {progress.percent}%
                            </span>
                          )}
                          {clippedRight && <span className="ml-auto text-[9px] opacity-60">▶</span>}
                        </div>

                        {/* Right resize handle */}
                        {!clippedRight && (
                          <div
                            onPointerDown={(e) => beginDrag(e, task, 'resize-right')}
                            className="absolute inset-y-0 right-0 z-20 flex w-2 cursor-ew-resize items-center justify-center opacity-0 group-hover:opacity-100"
                            aria-label="Resize deadline"
                          >
                            <span className="h-3.5 w-0.5 rounded-full" style={{ backgroundColor: barColor }} />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

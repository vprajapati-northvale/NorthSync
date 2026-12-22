import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, GanttChartSquare, Pause, Play, Plus, Send, Timer } from 'lucide-react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '@/src/context/StoreContext';
import {
  formatLongDate,
  formatShortDate,
  getDateKeyInTz,
  getGreeting,
  getTodayDateKey,
  isTaskDueToday,
  isTaskOverdue,
  offsetDateKey,
  PRIORITY_META,
} from '@/src/lib/utils';
import { CompanyMark } from '@/src/components/ui/Primitives';
import { TaskGanttRoadmap } from '@/src/components/tasks/TaskGanttRoadmap';
import { CalendarSyncModal } from '@/src/components/modals/CalendarSyncModal';
import { CalendarSyncButton } from '@/src/components/calendar/CalendarSyncButton';

interface MyWorkspaceProps {
  onOpenTask: (taskId: string) => void;
  onOpenNewTask: () => void;
}

const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17];

export function MyWorkspace({ onOpenTask, onOpenNewTask }: MyWorkspaceProps) {
  const { state, currentUser, getCompany, startTimer, pauseTimer, resumeTimer, submitTimerWork, logManualTime, updateTask } = useStore();
  const tz = state.settings.timezone;
  const todayKey = getTodayDateKey(tz);

  const [tab, setTab] = useState<'overdue' | 'upcoming' | 'completed' | 'approvals'>('overdue');
  const [scheduleView, setScheduleView] = useState<'daily' | 'roadmap'>('daily');
  const [manualTaskId, setManualTaskId] = useState<string | null>(null);
  const [manualMinutes, setManualMinutes] = useState('30');
  const [manualNote, setManualNote] = useState('');
  const [calSyncOpen, setCalSyncOpen] = useState(false);

  interface TimelineDrag {
    taskId: string;
    mode: 'move' | 'resize';
    originX: number;
    trackWidth: number;
    origStart: number;
    origDuration: number;
    hourDelta: number;
    moved: boolean;
  }

  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const timelineDragRef = useRef<TimelineDrag | null>(null);
  const [timelineDrag, setTimelineDrag] = useState<TimelineDrag | null>(null);

  const computeTimelinePreview = (d: TimelineDrag): { startHour: number; duration: number } => {
    if (d.mode === 'move') {
      const clampedStart = Math.max(8, Math.min(18 - d.origDuration, d.origStart + d.hourDelta));
      return { startHour: clampedStart, duration: d.origDuration };
    }
    const maxDur = Math.max(1, 18 - d.origStart);
    const clampedDur = Math.max(1, Math.min(Math.min(8, maxDur), d.origDuration + d.hourDelta));
    return { startHour: d.origStart, duration: clampedDur };
  };

  useEffect(() => {
    if (!timelineDrag) return;

    const handleMove = (e: PointerEvent) => {
      const cur = timelineDragRef.current;
      if (!cur || cur.trackWidth <= 0) return;
      const dx = e.clientX - cur.originX;
      const moved = cur.moved || Math.abs(dx) > 4;
      const hourWidth = cur.trackWidth / 10;
      const hourDelta = Math.round(dx / hourWidth);
      if (hourDelta === cur.hourDelta && moved === cur.moved) return;
      const next: TimelineDrag = { ...cur, hourDelta, moved };
      timelineDragRef.current = next;
      setTimelineDrag(next);
    };

    const handleUp = () => {
      const cur = timelineDragRef.current;
      timelineDragRef.current = null;
      setTimelineDrag(null);
      if (!cur) return;

      if (!cur.moved) {
        if (cur.mode === 'move') onOpenTask(cur.taskId);
        return;
      }

      const next = computeTimelinePreview(cur);
      if (next.startHour !== cur.origStart || next.duration !== cur.origDuration) {
        updateTask(
          cur.taskId,
          { scheduledHour: next.startHour, durationHours: next.duration },
          'Rescheduled on Daily timeline'
        );
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };
  }, [timelineDrag !== null, onOpenTask, updateTask]);

  const startTimelineDrag = (
    e: React.PointerEvent,
    taskId: string,
    mode: 'move' | 'resize',
    origStart: number,
    origDuration: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const width = timelineTrackRef.current?.getBoundingClientRect().width || 600;
    const next: TimelineDrag = {
      taskId,
      mode,
      originX: e.clientX,
      trackWidth: width,
      origStart,
      origDuration,
      hourDelta: 0,
      moved: false,
    };
    timelineDragRef.current = next;
    setTimelineDrag(next);
  };

  const formatHourLabel = (h: number) => `${String(h).padStart(2, '0')}:00`;

  const myTasks = useMemo(
    () => state.tasks.filter((t) => !t.archived && t.assignedToId === currentUser.id),
    [state.tasks, currentUser.id]
  );

  const todayTasks = useMemo(
    () =>
      myTasks.filter(
        (t) =>
          t.status !== 'completed' &&
          (isTaskDueToday(t, tz) || t.scheduledHour !== undefined || t.status === 'in_progress' || t.status === 'content_writing')
      ),
    [myTasks, tz]
  );

  const overdueTasks = useMemo(() => myTasks.filter((t) => isTaskOverdue(t, tz)), [myTasks, tz]);
  const upcomingTasks = useMemo(
    () => myTasks.filter((t) => t.status !== 'completed' && !isTaskOverdue(t, tz) && t.deadline >= todayKey),
    [myTasks, tz, todayKey]
  );
  const completedTasks = useMemo(() => myTasks.filter((t) => t.status === 'completed'), [myTasks]);
  const pendingApprovalTasks = useMemo(
    () =>
      state.tasks.filter(
        (t) =>
          !t.archived &&
          (t.status === 'final_approval_pending' || t.status === 'under_review') &&
          (t.reviewerId === currentUser.id || (currentUser.permissions.canApproveFinal && t.status === 'final_approval_pending'))
      ),
    [state.tasks, currentUser]
  );

  const estimatedHoursRemaining = useMemo(
    () =>
      myTasks
        .filter((t) => t.status !== 'completed')
        .reduce((sum, t) => sum + Math.max(0, t.estimatedHours - t.actualHours), 0),
    [myTasks]
  );

  const loggedTodayMinutes = useMemo(
    () =>
      state.timeEntries
        .filter((te) => te.employeeId === currentUser.id && getDateKeyInTz(te.endedAt, tz) === todayKey)
        .reduce((sum, te) => sum + te.minutes, 0),
    [state.timeEntries, currentUser.id, todayKey, tz]
  );

  // Weekly personal productivity summary chart (Taskmate smooth lavender curve)
  const weeklySummary = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => offsetDateKey(i - 6, todayKey));
    return days.map((dKey) => {
      const label = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(
        new Date(`${dKey}T12:00:00Z`)
      );
      const actions = state.activities.filter(
        (a) => a.actorId === currentUser.id && getDateKeyInTz(a.timestamp, tz) === dKey
      ).length;
      const mins = state.timeEntries
        .filter((te) => te.employeeId === currentUser.id && getDateKeyInTz(te.endedAt, tz) === dKey)
        .reduce((s, te) => s + te.minutes, 0);
      return { date: label, actions, hours: Number((mins / 60).toFixed(1)) };
    });
  }, [state.activities, state.timeEntries, currentUser.id, todayKey, tz]);

  const timelineTasks = useMemo(() => {
    const withSchedule = todayTasks.slice(0, 4);
    return withSchedule.map((t, i) => ({
      task: t,
      startHour: Math.max(8, Math.min(17, t.scheduledHour ?? Math.min(16, 9 + i * 2))),
      duration: Math.max(1, Math.min(8, t.durationHours ?? 2)),
    }));
  }, [todayTasks]);

  const tabTasks =
    tab === 'overdue'
      ? overdueTasks
      : tab === 'upcoming'
        ? upcomingTasks
        : tab === 'completed'
          ? completedTasks
          : pendingApprovalTasks;

  const firstName = currentUser.name.split(' ')[0];

  const handleLogManual = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTaskId) return;
    logManualTime(manualTaskId, Number(manualMinutes) || 0, manualNote);
    setManualTaskId(null);
    setManualMinutes('30');
    setManualNote('');
  };

  return (
    <div className="canvas-ambient min-h-[calc(100vh-60px)] p-4 lg:p-6">
      <div className="mx-auto max-w-[1380px] space-y-8">
        {/* Minimalist Greeting & Summary counters */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
              {getGreeting(tz)}, {firstName}
            </h2>
            <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8E95A8]">
              {formatLongDate(todayKey)} · {estimatedHoursRemaining.toFixed(1)}h remaining ·{' '}
              {(loggedTodayMinutes / 60).toFixed(1)}h logged today
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 sm:gap-8">
            <div className="flex items-center gap-6 sm:gap-8">
              <div>
                <p className="text-[11px] text-[#8C92A3]">Overdue</p>
                <p className={`font-display text-xl font-semibold tabular-nums ${overdueTasks.length > 0 ? 'text-red-600 dark:text-red-400' : 'text-[#14151A] dark:text-[#EDEEF2]'}`}>
                  {overdueTasks.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#8C92A3]">Upcoming</p>
                <p className="font-display text-xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">
                  {upcomingTasks.length}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-[#8C92A3]">Completed</p>
                <p className="font-display text-xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">
                  {completedTasks.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <CalendarSyncButton compact onOpenModal={() => setCalSyncOpen(true)} />
              <button
                onClick={onOpenNewTask}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add task
              </button>
            </div>
          </div>
        </div>

        {/* Top 2-column grid: Today's Task + Daily Timeline */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Today's Task (flat hairline list) */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 xl:col-span-5 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-baseline gap-2">
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">Today&apos;s tasks</h3>
                <span className="text-xs text-[#8C92A3] tabular-nums">{todayTasks.length}</span>
              </div>
              <span className="text-[11px] text-[#8C92A3]">Focus queue</span>
            </div>

            <div className="divide-y divide-[#F1F2F6] dark:divide-[#1B1D24]">
              {todayTasks.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#8C92A3]">No active tasks assigned for today.</p>
              ) : (
                todayTasks.slice(0, 5).map((task) => {
                  const comp = getCompany(task.companyId);
                  const isTimerHere = state.activeTimer?.taskId === task.id;
                  const isRunning = isTimerHere && state.activeTimer?.running;
                  const pMeta = PRIORITY_META[task.priority];

                  return (
                    <div key={task.id} className="py-3.5 first:pt-1 last:pb-1">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          onClick={() => onOpenTask(task.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="truncate text-[13px] font-semibold text-[#171923] hover:text-[#624CD4] dark:text-[#EEF0F4]">
                            {task.title}
                          </p>
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-[#7B8396] dark:text-[#8E96AA]">
                            <CompanyMark company={comp} size="xs" />
                            <span>{comp?.shortCode}</span>
                            <span aria-hidden="true">·</span>
                            <span>{task.category}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {task.actualHours}h / {task.estimatedHours}h
                            </span>
                          </div>
                        </button>

                        <div className="text-right shrink-0">
                          <p className="text-[11px] text-[#7B8396] tabular-nums">Due {formatShortDate(task.deadline)}</p>
                          <p className="text-[11px] font-semibold" style={{ color: pMeta.color }}>
                            {pMeta.label} priority
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECEEF5] pt-2.5 dark:border-[#262B3A]">
                        <div className="flex items-center gap-1.5">
                          {isRunning ? (
                            <button
                              onClick={pauseTimer}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
                            >
                              <Pause className="h-3 w-3" /> Pause work
                            </button>
                          ) : (
                            <button
                              onClick={() => (isTimerHere ? resumeTimer() : startTimer(task.id))}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#EAE6FD] px-2.5 py-1 text-[11px] font-semibold text-[#4F3BB8] hover:bg-[#DED7FB] dark:bg-[#7661E2]/25 dark:text-[#CFC6FD] cursor-pointer"
                            >
                              <Play className="h-3 w-3" /> {isTimerHere ? 'Resume' : 'Start work'}
                            </button>
                          )}

                          <button
                            onClick={() => submitTimerWork(task.id, 'Submitted from My Workspace', true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 dark:border-[#2C3346] dark:bg-[#1E2230] dark:text-[#CBD5E1] cursor-pointer"
                          >
                            <Send className="h-3 w-3" /> Submit work
                          </button>
                        </div>

                        <button
                          onClick={() => setManualTaskId(task.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#647087] hover:text-[#624CD4] dark:text-[#9AA3B5] cursor-pointer"
                        >
                          <Timer className="h-3 w-3" /> Log time
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Daily Horizontal Timeline / Gantt Roadmap Switcher */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 xl:col-span-7 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-bold text-[#171923] dark:text-[#EEF0F4]">
                  {scheduleView === 'daily' ? 'Daily timeline' : 'Project roadmap'}
                </h3>
                <span className="text-xs text-[#7B8396]">({tz})</span>
              </div>
              <div className="flex items-center gap-2.5">
                {scheduleView === 'daily' && (
                  <span className="hidden text-[11px] text-[#7B8396] sm:inline">
                    Drag to reschedule · Edge to resize
                  </span>
                )}
                <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-0.5 dark:bg-[#1A1E29]">
                  <button
                    type="button"
                    onClick={() => setScheduleView('daily')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      scheduleView === 'daily'
                        ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                        : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
                    }`}
                  >
                    <Clock className="h-3 w-3" />
                    Daily
                  </button>
                  <button
                    type="button"
                    onClick={() => setScheduleView('roadmap')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      scheduleView === 'roadmap'
                        ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                        : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
                    }`}
                  >
                    <GanttChartSquare className="h-3 w-3" />
                    Gantt
                  </button>
                </div>
              </div>
            </div>

            {scheduleView === 'roadmap' ? (
              <TaskGanttRoadmap
                tasks={myTasks.filter((t) => t.status !== 'completed')}
                onSelectTask={onOpenTask}
              />
            ) : (
            <div className="custom-scrollbar overflow-x-auto pb-2 select-none">
              <div className="min-w-[600px]">
                {/* Hour ticks */}
                <div className="grid grid-cols-10 border-b border-[#ECEEF4] pb-2 text-center text-[11px] font-medium text-[#7B8396] tabular-nums dark:border-[#232836]">
                  {HOURS.map((h) => (
                    <span key={h}>{String(h).padStart(2, '0')}:00</span>
                  ))}
                </div>

                {/* Timeline lanes */}
                <div ref={timelineTrackRef} className="relative mt-4 min-h-[210px] space-y-3">
                  {/* Vertical hour guidelines */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-10">
                    {HOURS.map((h) => (
                      <div key={h} className="border-r border-dashed border-[#ECEEF4] dark:border-[#202432]" />
                    ))}
                  </div>

                  {timelineTasks.length === 0 ? (
                    <p className="relative z-10 py-14 text-center text-xs text-[#7B8396]">
                      Start or assign tasks with deadlines today to see them scheduled here.
                    </p>
                  ) : (
                    timelineTasks.map(({ task, startHour, duration }, idx) => {
                      const isDragging = timelineDrag?.taskId === task.id;
                      const preview =
                        isDragging && timelineDrag
                          ? computeTimelinePreview(timelineDrag)
                          : { startHour, duration };
                      const leftPct = Math.max(0, Math.min(90, ((preview.startHour - 8) / 10) * 100));
                      const widthPct = Math.max(10, Math.min(100 - leftPct, (preview.duration / 10) * 100));
                      const isLavender = idx % 2 === 1;
                      const rangeText = `${formatHourLabel(preview.startHour)}–${formatHourLabel(preview.startHour + preview.duration)}`;

                      return (
                        <div key={task.id} className="relative h-11">
                          <div
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                onOpenTask(task.id);
                              }
                            }}
                            onPointerDown={(e) => startTimelineDrag(e, task.id, 'move', startHour, duration)}
                            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            title={`${task.title} (${rangeText})`}
                            className={`group absolute top-0 flex h-10 items-center justify-between gap-2 rounded-xl border px-3 text-left transition-shadow ${
                              isDragging
                                ? 'z-30 cursor-grabbing shadow-md ring-2 ring-[#624CD4]/25'
                                : 'z-10 cursor-grab hover:shadow-xs'
                            } ${
                              isLavender
                                ? 'border-[#8B78EB] bg-[#F4F2FE] text-[#3F2DA3] dark:border-[#7661E2] dark:bg-[#7661E2]/20 dark:text-[#DDD6FE]'
                                : 'border-[#E6C36B] bg-[#FFFBEB] text-[#7A5600] dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200'
                            }`}
                          >
                            <span className="truncate text-xs font-semibold">
                              {isDragging ? rangeText : task.title}
                            </span>
                            {!isDragging && preview.duration >= 2 && (
                              <span className="hidden shrink-0 font-mono text-[10px] opacity-70 tabular-nums sm:inline">
                                {rangeText}
                              </span>
                            )}
                            <div
                              onPointerDown={(e) => startTimelineDrag(e, task.id, 'resize', startHour, duration)}
                              className="absolute inset-y-0 right-0 flex w-2.5 cursor-ew-resize items-center justify-center opacity-0 group-hover:opacity-100"
                              aria-label="Resize task duration"
                            >
                              <span
                                className={`h-4 w-0.5 rounded-full ${
                                  isLavender ? 'bg-[#624CD4]' : 'bg-amber-600'
                                }`}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
            )}
          </div>
        </div>

        {/* Bottom 2-column grid: Tabbed task list + Productivity Summary area chart */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Tabbed Task List */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 xl:col-span-5 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-3 flex items-center gap-4 border-b border-[#F1F2F6] dark:border-[#1B1D24] overflow-x-auto">
              {[
                { id: 'overdue', label: 'Overdue', count: overdueTasks.length },
                { id: 'upcoming', label: 'Upcoming', count: upcomingTasks.length },
                { id: 'approvals', label: 'Approvals', count: pendingApprovalTasks.length },
                { id: 'completed', label: 'Completed', count: completedTasks.length },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as typeof tab)}
                  className={`relative pb-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    tab === t.id
                      ? 'text-[#14151A] dark:text-[#EDEEF2]'
                      : 'text-[#8C92A3] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
                  }`}
                >
                  {t.label} <span className="ml-0.5 tabular-nums opacity-70">({t.count})</span>
                  {tab === t.id && (
                    <span className="absolute inset-x-0 bottom-0 h-[1.5px] rounded-full bg-[#14151A] dark:bg-[#EDEEF2]" />
                  )}
                </button>
              ))}
            </div>

            <div className="divide-y divide-[#F1F2F6] dark:divide-[#1B1D24]">
              {tabTasks.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#8C92A3]">Nothing in this queue right now.</p>
              ) : (
                tabTasks.slice(0, 6).map((task) => {
                  const comp = getCompany(task.companyId);
                  return (
                    <button
                      key={task.id}
                      onClick={() => onOpenTask(task.id)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:opacity-80 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-medium text-[#14151A] dark:text-[#EDEEF2]">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#8C92A3]">
                          {comp?.name} · {task.category}
                        </p>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-[11px] text-[#6B7280] dark:text-[#8E95A8]">{formatShortDate(task.deadline)}</p>
                        <p className="text-[11px] font-medium" style={{ color: PRIORITY_META[task.priority].color }}>
                          {PRIORITY_META[task.priority].label}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Weekly Productivity Summary Chart */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 xl:col-span-7 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#171923] dark:text-[#EEF0F4]">
                  Weekly productivity summary
                </h3>
                <p className="text-xs text-[#7B8396] dark:text-[#8E96AA]">
                  Recorded activity events &amp; logged hours across all assigned companies
                </p>
              </div>
            </div>

            <div className="h-[220px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weeklySummary} margin={{ top: 10, right: 12, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="taskmateGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#7661E2" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#7661E2" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#8B93A7' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8B93A7' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: state.settings.theme === 'dark' ? '#1A1E29' : '#FFFFFF',
                      border: '1px solid #E6E7EF',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="actions"
                    name="Actions recorded"
                    stroke="#624CD4"
                    strokeWidth={2.5}
                    fill="url(#taskmateGrad)"
                    activeDot={{ r: 5, fill: '#624CD4', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* Quick manual time log modal */}
      {manualTaskId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <form
            onSubmit={handleLogManual}
            className="w-full max-w-sm rounded-2xl border border-[#E6E7EF] bg-white p-5 shadow-xl dark:border-[#262B3A] dark:bg-[#161923]"
          >
            <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Log time manually</h3>
            <p className="mt-1 text-xs text-[#647087] dark:text-[#9AA3B5]">
              {state.tasks.find((t) => t.id === manualTaskId)?.title}
            </p>
            <div className="mt-4 space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Minutes spent</span>
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={manualMinutes}
                  onChange={(e) => setManualMinutes(e.target.value)}
                  className="w-full rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Work note (optional)</span>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="What did you complete?"
                  className="w-full rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
                />
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualTaskId(null)}
                className="rounded-lg px-3 py-1.5 text-xs font-medium text-[#647087] hover:bg-[#F3F4F8] dark:hover:bg-[#222736] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#624CD4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
              >
                Save time entry
              </button>
            </div>
          </form>
        </div>
      )}
      <CalendarSyncModal
        open={calSyncOpen}
        onClose={() => setCalSyncOpen(false)}
        tasks={myTasks.filter((t) => t.status !== 'completed')}
        heading="Sync My Tasks to Google Calendar"
      />
    </div>
  );
}

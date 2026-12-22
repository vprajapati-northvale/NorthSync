import React, { useMemo, useState } from 'react';
import { AlertTriangle, BellRing, Building2, Clock, Download, FileSpreadsheet, FileText, Hourglass, Layers, Users } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import {
  ACTION_LABELS,
  exportSummaryToCSV,
  exportSummaryToPDF,
  formatDurationInStage,
  formatLongDate,
  formatTime,
  getDateKeyInTz,
  getHoursInStage,
  getTodayDateKey,
  offsetDateKey,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, EmptyState } from '@/src/components/ui/Primitives';

interface DailySummaryPageProps {
  onOpenTask: (taskId: string) => void;
}

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
type SummaryView = 'employee' | 'company' | 'department' | 'timeline';

export function DailySummaryPage({ onOpenTask }: DailySummaryPageProps) {
  const { state, getEmployee, getCompany, showToast, nudgeTaskReviewer } = useStore();
  const tz = state.settings.timezone;
  const todayKey = getTodayDateKey(tz);

  const [preset, setPreset] = useState<DatePreset>('today');
  const [customDate, setCustomDate] = useState(todayKey);
  const [view, setView] = useState<SummaryView>('employee');
  const [companyFilter, setCompanyFilter] = useState('all');

  const { filteredEvents, rangeLabel, filenameLabel } = useMemo(() => {
    const yesterday = offsetDateKey(-1, todayKey);
    const weekStart = offsetDateKey(-6, todayKey);
    const monthStart = `${todayKey.slice(0, 7)}-01`;

    const events = state.activities
      .filter((ev) => {
        if (companyFilter !== 'all' && ev.companyId !== companyFilter) return false;
        const evDate = getDateKeyInTz(ev.timestamp, tz);
        if (preset === 'today') return evDate === todayKey;
        if (preset === 'yesterday') return evDate === yesterday;
        if (preset === 'week') return evDate >= weekStart && evDate <= todayKey;
        if (preset === 'month') return evDate >= monthStart && evDate <= todayKey;
        return evDate === customDate;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

    const label =
      preset === 'today'
        ? `Today · ${formatLongDate(todayKey)}`
        : preset === 'yesterday'
          ? `Yesterday · ${formatLongDate(yesterday)}`
          : preset === 'week'
            ? `This Week (${weekStart} to ${todayKey})`
            : preset === 'month'
              ? `This Month (${monthStart} to ${todayKey})`
              : formatLongDate(customDate);

    const file = preset === 'custom' ? customDate : `${preset}-${todayKey}`;
    return { filteredEvents: events, rangeLabel: label, filenameLabel: file };
  }, [state.activities, preset, customDate, companyFilter, tz, todayKey]);

  const metrics = useMemo(() => {
    const activePeople = new Set(filteredEvents.map((e) => e.actorId)).size;
    const companiesTouched = new Set(filteredEvents.map((e) => e.companyId)).size;
    const approvalsHandled = filteredEvents.filter(
      (e) => e.action === 'task_approved' || e.action === 'design_approved' || e.action === 'changes_requested'
    ).length;
    return { total: filteredEvents.length, activePeople, companiesTouched, approvalsHandled };
  }, [filteredEvents]);

  const idleEmployees = useMemo(() => {
    const activeIds = new Set(filteredEvents.map((e) => e.actorId));
    return state.employees.filter((emp) => !activeIds.has(emp.id));
  }, [filteredEvents, state.employees]);

  const stalledApprovals = useMemo(() => {
    const threshold = Math.max(1, state.settings.stalledApprovalHours || 2);
    return state.tasks
      .filter((t) => {
        if (t.archived) return false;
        if (companyFilter !== 'all' && t.companyId !== companyFilter) return false;
        if (t.status !== 'under_review' && t.status !== 'final_approval_pending') return false;
        return getHoursInStage(t.stageEnteredAt) >= threshold;
      })
      .sort((a, b) => getHoursInStage(b.stageEnteredAt) - getHoursInStage(a.stageEnteredAt));
  }, [state.tasks, state.settings.stalledApprovalHours, companyFilter]);

  const groupedByEmployee = useMemo(() => {
    const map = new Map<string, typeof filteredEvents>();
    filteredEvents.forEach((ev) => {
      const list = map.get(ev.actorId) || [];
      list.push(ev);
      map.set(ev.actorId, list);
    });
    return Array.from(map.entries()).map(([actorId, events]) => ({
      employee: getEmployee(actorId),
      events,
    }));
  }, [filteredEvents, getEmployee]);

  const groupedByCompany = useMemo(() => {
    const map = new Map<string, typeof filteredEvents>();
    filteredEvents.forEach((ev) => {
      const list = map.get(ev.companyId) || [];
      list.push(ev);
      map.set(ev.companyId, list);
    });
    return Array.from(map.entries()).map(([compId, events]) => ({
      company: getCompany(compId),
      events,
    }));
  }, [filteredEvents, getCompany]);

  const groupedByDepartment = useMemo(() => {
    const map = new Map<string, typeof filteredEvents>();
    filteredEvents.forEach((ev) => {
      const list = map.get(ev.department) || [];
      list.push(ev);
      map.set(ev.department, list);
    });
    return Array.from(map.entries()).map(([department, events]) => ({ department, events }));
  }, [filteredEvents]);

  const handleCSV = () => {
    exportSummaryToCSV(filteredEvents, state.employees, state.companies, tz, filenameLabel);
    showToast({ title: 'CSV exported', description: `${filteredEvents.length} activity records downloaded.`, variant: 'success' });
  };

  const handlePDF = () => {
    exportSummaryToPDF(filteredEvents, state.employees, state.companies, tz, rangeLabel, filenameLabel);
    showToast({ title: 'PDF exported', description: `Director Daily Summary saved cleanly.`, variant: 'success' });
  };

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 p-4 lg:p-6">
      {/* Header + Export buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#171923] dark:text-[#EEF0F4]">
            Director&apos;s Daily Summary
          </h2>
          <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">
            Automatic append-only log of every task created, started, reviewed, approved, handed over, or published across all companies.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCSV}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E7EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#F5F6FA] disabled:opacity-45 dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#CBD5E1] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </button>
          <button
            onClick={handlePDF}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#533FC0] disabled:opacity-45 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#E6E7EF] bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-[#242938] dark:bg-[#151821]">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-1 dark:bg-[#1A1E29]">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'custom', label: 'Custom Date' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPreset(p.id as DatePreset)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  preset === p.id
                    ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                    : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <input
              type="date"
              value={customDate}
              onChange={(e) => setCustomDate(e.target.value)}
              className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-2.5 py-1.5 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
            />
          )}
        </div>

        <select
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
        >
          <option value="all">All companies</option>
          {state.companies.filter((c) => !c.archived).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Live summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
          <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">Recorded activities</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#171923] tabular-nums dark:text-[#EEF0F4]">{metrics.total}</p>
        </div>
        <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
          <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">Employees active</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#624CD4] tabular-nums dark:text-[#B7A9FA]">{metrics.activePeople}</p>
        </div>
        <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
          <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">Companies covered</p>
          <p className="mt-1 font-display text-2xl font-bold text-[#171923] tabular-nums dark:text-[#EEF0F4]">{metrics.companiesTouched}</p>
        </div>
        <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
          <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">Approvals / reviews</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">{metrics.approvalsHandled}</p>
        </div>
      </div>

      {/* Director Attention Strip: Idle Employees & Stalled Approvals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-amber-200 bg-amber-50/55 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <h3 className="text-xs font-bold">Zero-activity employees ({idleEmployees.length})</h3>
            </div>
            <span className="text-[11px] text-amber-800/80 dark:text-amber-200/80">{preset === 'today' ? 'Today' : 'Selected range'}</span>
          </div>
          {idleEmployees.length === 0 ? (
            <p className="mt-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              Every team member recorded activity during this period.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {idleEmployees.map((emp) => (
                <div
                  key={emp.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-amber-200/90 bg-white px-2.5 py-1.5 text-xs dark:border-amber-500/25 dark:bg-[#1B1F2C]"
                >
                  <Avatar employee={emp} size="xs" />
                  <div className="leading-tight">
                    <p className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{emp.name}</p>
                    <p className="text-[10px] text-[#7B8396] dark:text-[#9AA3B5]">{emp.role}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-red-200 bg-red-50/50 p-4 dark:border-red-500/30 dark:bg-red-500/10">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-red-900 dark:text-red-300">
              <Hourglass className="h-4 w-4 shrink-0" />
              <h3 className="text-xs font-bold">
                Stalled approvals ({stalledApprovals.length})
              </h3>
            </div>
            <span className="text-[11px] text-red-800/80 tabular-nums dark:text-red-200/80">
              &ge; {state.settings.stalledApprovalHours || 2}h in stage
            </span>
          </div>
          {stalledApprovals.length === 0 ? (
            <p className="mt-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              No reviews or final approvals are currently stalled.
            </p>
          ) : (
            <div className="mt-3 space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
              {stalledApprovals.map((task) => {
                const reviewer = getEmployee(task.reviewerId);
                const comp = getCompany(task.companyId);
                return (
                  <div
                    key={task.id}
                    className="flex w-full items-center justify-between gap-2.5 rounded-lg border border-red-200/80 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-red-300 dark:border-red-500/25 dark:bg-[#1B1F2C]"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate font-semibold text-[#171923] hover:text-[#624CD4] dark:text-[#EEF0F4]">
                        <span className="font-mono text-[#624CD4] mr-1.5 dark:text-[#B7A9FA]">{task.code}</span>
                        {task.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#647087] dark:text-[#9AA3B5]">
                        {comp?.name} · Awaiting {reviewer?.name || 'Director'}
                      </p>
                    </button>
                    <span className="shrink-0 rounded-md bg-red-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-red-700 tabular-nums dark:bg-red-500/20 dark:text-red-300">
                      {formatDurationInStage(task.stageEnteredAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => nudgeTaskReviewer(task.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
                    >
                      <BellRing className="h-3 w-3" />
                      Nudge
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Four summary views switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-1 dark:bg-[#191D28]">
          {[
            { id: 'employee', label: 'By employee', icon: Users },
            { id: 'company', label: 'By company', icon: Building2 },
            { id: 'department', label: 'By department', icon: Layers },
            { id: 'timeline', label: 'Activity timeline', icon: Clock },
          ].map((v) => {
            const Icon = v.icon;
            return (
              <button
                key={v.id}
                onClick={() => setView(v.id as SummaryView)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  view === v.id
                    ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                    : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{v.label}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs font-medium text-[#7B8396]">{rangeLabel}</p>
      </div>

      {filteredEvents.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No activities recorded for this selection"
          description="Select another date range or company filter to inspect historical activity across NorthSync."
        />
      ) : (
        <>
          {view === 'employee' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {groupedByEmployee.map(({ employee, events }) => (
                <div
                  key={employee?.id || 'unknown'}
                  className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[#F1F2F7] pb-3 dark:border-[#212533]">
                    <div className="flex items-center gap-2.5">
                      <Avatar employee={employee} size="md" />
                      <div>
                        <h3 className="text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">{employee?.name}</h3>
                        <p className="text-[11px] text-[#7B8396]">
                          {employee?.role} · {employee?.department}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#624CD4] tabular-nums dark:text-[#B7A9FA]">
                      {events.length} action{events.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {events.map((ev) => {
                      const comp = getCompany(ev.companyId);
                      return (
                        <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                          <span className="w-16 shrink-0 pt-0.5 font-mono text-[10px] text-[#8B93A7] tabular-nums">
                            {formatTime(ev.timestamp, tz)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                {ACTION_LABELS[ev.action]}
                              </span>
                              <span className="text-[#9AA2B5]">·</span>
                              <button
                                onClick={() => onOpenTask(ev.taskId)}
                                className="font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
                              >
                                {ev.taskCode}
                              </button>
                              <span className="text-[#9AA2B5]">·</span>
                              <span className="text-[#7B8396]">{comp?.shortCode}</span>
                            </div>
                            <p className="mt-0.5 text-[#4B5565] dark:text-[#CBD5E1]">{ev.summary}</p>
                            {ev.comment && (
                              <p className="mt-0.5 italic text-[11px] text-[#647087] dark:text-[#9AA3B5]">&ldquo;{ev.comment}&rdquo;</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === 'company' && (
            <div className="space-y-4">
              {groupedByCompany.map(({ company, events }) => (
                <div
                  key={company?.id || 'unknown'}
                  className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[#F1F2F7] pb-3 dark:border-[#212533]">
                    <div className="flex items-center gap-2.5">
                      <CompanyMark company={company} size="md" />
                      <div>
                        <h3 className="text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">{company?.name}</h3>
                        <p className="text-[11px] text-[#7B8396]">{company?.sector}</p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#171923] tabular-nums dark:text-[#EEF0F4]">
                      {events.length} events
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {events.map((ev) => {
                      const actor = getEmployee(ev.actorId);
                      return (
                        <div key={ev.id} className="flex items-start gap-3 text-xs">
                          <span className="w-16 shrink-0 font-mono text-[10px] text-[#8B93A7] tabular-nums pt-0.5">
                            {formatTime(ev.timestamp, tz)}
                          </span>
                          <Avatar employee={actor} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[#334155] dark:text-[#CBD5E1]">
                              <strong className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{actor?.name}</strong> —{' '}
                              {ev.summary}{' '}
                              <button
                                onClick={() => onOpenTask(ev.taskId)}
                                className="font-mono text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
                              >
                                [{ev.taskCode}]
                              </button>
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === 'department' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {groupedByDepartment.map(({ department, events }) => (
                <div
                  key={department}
                  className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]"
                >
                  <div className="mb-3 flex items-center justify-between border-b border-[#F1F2F7] pb-2.5 dark:border-[#212533]">
                    <h3 className="text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">{department}</h3>
                    <span className="text-xs font-medium text-[#7B8396] tabular-nums">{events.length} events</span>
                  </div>
                  <div className="space-y-2.5">
                    {events.map((ev) => {
                      const actor = getEmployee(ev.actorId);
                      const comp = getCompany(ev.companyId);
                      return (
                        <div key={ev.id} className="text-xs">
                          <p className="text-[#171923] dark:text-[#EEF0F4]">
                            <span className="font-mono text-[10px] text-[#8B93A7] mr-2 tabular-nums">
                              {formatTime(ev.timestamp, tz)}
                            </span>
                            <strong>{actor?.name}</strong> · {ACTION_LABELS[ev.action]} ({comp?.shortCode} ·{' '}
                            <button onClick={() => onOpenTask(ev.taskId)} className="text-[#624CD4] hover:underline cursor-pointer">
                              {ev.taskCode}
                            </button>
                            )
                          </p>
                          <p className="mt-0.5 pl-16 text-[11px] text-[#647087] dark:text-[#9AA3B5]">{ev.summary}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {view === 'timeline' && (
            <div className="rounded-xl border border-[#E6E7EF] bg-white p-5 dark:border-[#242938] dark:bg-[#151821]">
              <div className="space-y-4">
                {filteredEvents.map((ev, idx) => {
                  const actor = getEmployee(ev.actorId);
                  const comp = getCompany(ev.companyId);
                  const isLast = idx === filteredEvents.length - 1;
                  return (
                    <div key={ev.id} className="relative flex gap-3.5">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[74px] top-7 bottom-[-16px] w-px bg-[#E6E7EF] dark:bg-[#262B3A]"
                        />
                      )}
                      <span className="w-14 shrink-0 pt-1 text-right font-mono text-[11px] text-[#7B8396] tabular-nums">
                        {formatTime(ev.timestamp, tz)}
                      </span>
                      <Avatar employee={actor} size="sm" />
                      <div className="min-w-0 flex-1 pb-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{actor?.name}</span>
                          <span className="text-[#7B8396]">{actor?.role}</span>
                          <span className="text-[#C1C7D4]">·</span>
                          <span className="font-medium text-[#624CD4] dark:text-[#B7A9FA]">{ACTION_LABELS[ev.action]}</span>
                          <span className="text-[#C1C7D4]">·</span>
                          <span className="text-[#4B5565] dark:text-[#CBD5E1]">{comp?.name}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#334155] dark:text-[#CBD5E1]">
                          <button
                            onClick={() => onOpenTask(ev.taskId)}
                            className="font-mono font-medium text-[#171923] hover:text-[#624CD4] hover:underline mr-1.5 dark:text-[#EEF0F4] cursor-pointer"
                          >
                            {ev.taskCode}
                          </button>
                          {ev.taskTitle} — {ev.summary}
                        </p>
                        {ev.comment && (
                          <p className="mt-1 text-[11px] italic text-[#647087] dark:text-[#9AA3B5]">&ldquo;{ev.comment}&rdquo;</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

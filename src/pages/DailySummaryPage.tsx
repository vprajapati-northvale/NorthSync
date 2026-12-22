import React, { useMemo, useState } from 'react';
import { AlertTriangle, BellRing, Building2, Clock, Download, FileSpreadsheet, FileText, Hourglass, Layers, Users } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import {
  ACTION_LABELS,
  canAccessCompany,
  exportSummaryToCSV,
  exportSummaryToPDF,
  filterAccessibleTasks,
  formatDurationInStage,
  formatLongDate,
  formatTime,
  getDateKeyInTz,
  getHoursInStage,
  getTodayDateKey,
  offsetDateKey,
  sortCompanies,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, EmptyState } from '@/src/components/ui/Primitives';

interface DailySummaryPageProps {
  onOpenTask: (taskId: string) => void;
}

type DatePreset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';
type SummaryView = 'employee' | 'company' | 'department' | 'timeline';

export function DailySummaryPage({ onOpenTask }: DailySummaryPageProps) {
  const { state, currentUser, getEmployee, getCompany, showToast, nudgeTaskReviewer } = useStore();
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
    return filterAccessibleTasks(state.tasks, currentUser)
      .filter((t) => {
        if (t.archived) return false;
        if (companyFilter !== 'all' && t.companyId !== companyFilter) return false;
        if (t.status !== 'under_review' && t.status !== 'final_approval_pending') return false;
        return getHoursInStage(t.stageEnteredAt) >= threshold;
      })
      .sort((a, b) => getHoursInStage(b.stageEnteredAt) - getHoursInStage(a.stageEnteredAt));
  }, [state.tasks, currentUser, state.settings.stalledApprovalHours, companyFilter]);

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
    <div className="mx-auto max-w-[1320px] space-y-6 px-4 py-6 lg:px-8">
      {/* Header + Export buttons */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            Daily Summary
          </h2>
          <p className="mt-1 text-xs text-[#8A909E]">
            Append-only log of activity across all companies, including stalled reviews and SLA breaches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCSV}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14151A] transition-colors hover:bg-[#F5F6F8] disabled:opacity-45 dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2] cursor-pointer"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            Export CSV
          </button>
          <button
            onClick={handlePDF}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#23252E] disabled:opacity-45 dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-0.5 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] p-0.5 dark:border-[#1B1D24] dark:bg-[#0C0D10]">
            {[
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'week', label: 'This Week' },
              { id: 'month', label: 'This Month' },
              { id: 'custom', label: 'Custom' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setPreset(p.id as DatePreset)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer ${
                  preset === p.id
                    ? 'bg-white text-[#14151A] shadow-xs dark:bg-[#181A22] dark:text-[#EDEEF2]'
                    : 'text-[#8A909E] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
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
              className="rounded-lg border border-[#ECEEF2] bg-white px-2.5 py-1.5 text-xs focus:border-[#624CD4] focus:outline-none dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2]"
            />
          )}
        </div>

        <select
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2]"
        >
          <option value="all">All companies</option>
          {sortCompanies(state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* Unified hairline KPI strip */}
      <div className="grid grid-cols-2 divide-x divide-y divide-[#ECEEF2] overflow-hidden rounded-xl border border-[#ECEEF2] bg-white sm:grid-cols-4 sm:divide-y-0 dark:divide-[#1B1D24] dark:border-[#1B1D24] dark:bg-[#111216]">
        <div className="px-5 py-4">
          <p className="text-[11px] font-medium text-[#8A909E]">Recorded activities</p>
          <p className="mt-1 font-display text-2xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{metrics.total}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-medium text-[#8A909E]">Employees active</p>
          <p className="mt-1 font-display text-2xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{metrics.activePeople}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-medium text-[#8A909E]">Companies covered</p>
          <p className="mt-1 font-display text-2xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{metrics.companiesTouched}</p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-medium text-[#8A909E]">Approvals / reviews</p>
          <p className="mt-1 font-display text-2xl font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">{metrics.approvalsHandled}</p>
        </div>
      </div>

      {/* Director Attention Strip: Idle Employees & SLA Breached Approvals */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#ECEEF2] bg-white p-4 dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#14151A] dark:text-[#EDEEF2]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <h3 className="text-xs font-semibold">Zero-activity employees ({idleEmployees.length})</h3>
            </div>
            <span className="text-[11px] text-[#8A909E]">{preset === 'today' ? 'Today' : 'Selected range'}</span>
          </div>
          {idleEmployees.length === 0 ? (
            <p className="mt-2.5 text-xs text-emerald-600 dark:text-emerald-400">
              Every team member recorded activity during this period.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {idleEmployees.map((emp) => (
                <div
                  key={emp.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-2.5 py-1.5 text-xs dark:border-[#1F222C] dark:bg-[#0E0F13]"
                >
                  <Avatar employee={emp} size="xs" />
                  <div className="leading-tight">
                    <p className="font-medium text-[#14151A] dark:text-[#EDEEF2]">{emp.name}</p>
                    <p className="text-[10px] text-[#8A909E]">{emp.role}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#ECEEF2] bg-white p-4 dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#14151A] dark:text-[#EDEEF2]">
              <Hourglass className="h-4 w-4 shrink-0 text-red-500" />
              <h3 className="text-xs font-semibold">
                SLA breached approvals ({stalledApprovals.length})
              </h3>
            </div>
            <span className="text-[11px] text-[#8A909E] tabular-nums">
              &ge; {state.settings.stalledApprovalHours || 2}h SLA
            </span>
          </div>
          {stalledApprovals.length === 0 ? (
            <p className="mt-2.5 text-xs text-emerald-600 dark:text-emerald-400">
              All pending reviews are within the SLA window.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#ECEEF2] max-h-40 overflow-y-auto custom-scrollbar pr-1 dark:divide-[#1B1D24]">
              {stalledApprovals.map((task) => {
                const reviewer = getEmployee(task.reviewerId);
                const comp = getCompany(task.companyId);
                return (
                  <div
                    key={task.id}
                    className="flex w-full items-center justify-between gap-2.5 py-2 text-left text-xs first:pt-0 last:pb-0"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenTask(task.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate font-medium text-[#14151A] hover:text-[#624CD4] dark:text-[#EDEEF2]">
                        <span className="font-mono text-[#8A909E] mr-1.5">{task.code}</span>
                        {task.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#8A909E]">
                        {comp?.name} · Awaiting {reviewer?.name || 'Director'}
                      </p>
                    </button>
                    <span className="shrink-0 font-mono text-[11px] font-medium text-red-600 tabular-nums dark:text-red-400">
                      SLA · {formatDurationInStage(task.stageEnteredAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => nudgeTaskReviewer(task.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#ECEEF2] bg-[#FAFAFB] px-2 py-1 text-[11px] font-medium text-[#4B5565] hover:text-[#14151A] dark:border-[#1F222C] dark:bg-[#161820] dark:text-[#CBD5E1] cursor-pointer"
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

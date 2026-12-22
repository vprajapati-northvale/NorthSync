import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Columns3, GanttChartSquare, Plus, Table as TableIcon } from 'lucide-react';
import { INITIAL_FILTERS, TaskFilters, TaskStatus, TaskViewMode } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { ACTION_LABELS, formatDateTime, isTaskOverdue } from '@/src/lib/utils';
import { Avatar, AvatarStack, CompanyMark, StatusLabel } from '@/src/components/ui/Primitives';
import { KanbanBoard } from '@/src/components/tasks/KanbanBoard';
import { TaskTable } from '@/src/components/tasks/TaskTable';
import { TaskCalendar } from '@/src/components/tasks/TaskCalendar';
import { TaskGanttRoadmap } from '@/src/components/tasks/TaskGanttRoadmap';
import { FilterBar } from '@/src/components/tasks/FilterBar';

interface CompanyWorkspaceProps {
  companyId: string;
  onSelectTask: (taskId: string) => void;
  onOpenNewTask: (preset?: { companyId?: string; status?: TaskStatus }) => void;
}

export function CompanyWorkspace({ companyId, onSelectTask, onOpenNewTask }: CompanyWorkspaceProps) {
  const { state, getCompany, getEmployee } = useStore();
  const company = getCompany(companyId);
  const [subTab, setSubTab] = useState<'tasks' | 'approvals' | 'activity'>('tasks');
  const [viewMode, setViewMode] = useState<TaskViewMode>('board');
  const [filters, setFilters] = useState<TaskFilters>({ ...INITIAL_FILTERS, companyId });

  const tz = state.settings.timezone;

  const companyTasks = useMemo(
    () => state.tasks.filter((t) => t.companyId === companyId),
    [state.tasks, companyId]
  );

  const members = useMemo(
    () => state.employees.filter((e) => e.companyIds.includes(companyId)),
    [state.employees, companyId]
  );

  const activeCompanyTasks = useMemo(
    () => companyTasks.filter((t) => !t.archived),
    [companyTasks]
  );

  const filteredTasks = useMemo(() => {
    return companyTasks.filter((t) => {
      if (!filters.showArchived && t.archived) return false;
      if (filters.search && !`${t.title} ${t.code} ${t.category}`.toLowerCase().includes(filters.search.toLowerCase())) {
        return false;
      }
      if (filters.employeeId !== 'all' && t.assignedToId !== filters.employeeId) return false;
      if (filters.department !== 'all' && t.department !== filters.department) return false;
      if (filters.category !== 'all' && t.category !== filters.category) return false;
      if (filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.priority !== 'all' && t.priority !== filters.priority) return false;
      if (filters.quickFilter === 'overdue' && !isTaskOverdue(t, tz)) return false;
      if (filters.quickFilter === 'awaiting_approval' && t.status !== 'under_review' && t.status !== 'final_approval_pending') return false;
      return true;
    });
  }, [companyTasks, filters, tz]);

  const companyActivities = useMemo(
    () => state.activities.filter((a) => a.companyId === companyId),
    [state.activities, companyId]
  );

  const approvals = useMemo(
    () => activeCompanyTasks.filter((t) => t.status === 'under_review' || t.status === 'final_approval_pending' || t.approvalHistory.length > 0),
    [activeCompanyTasks]
  );

  if (!company) return null;

  const completedCount = activeCompanyTasks.filter((t) => t.status === 'completed').length;
  const activeCount = activeCompanyTasks.filter((t) => t.status !== 'completed').length;
  const overdueCount = activeCompanyTasks.filter((t) => isTaskOverdue(t, tz)).length;
  const awaitingCount = activeCompanyTasks.filter((t) => t.status === 'under_review' || t.status === 'final_approval_pending').length;
  const pct = activeCompanyTasks.length === 0 ? 0 : Math.round((completedCount / activeCompanyTasks.length) * 100);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 lg:p-6">
      {/* Company Header Card */}
      <div className="rounded-2xl border border-[#E6E7EF] bg-white p-5 dark:border-[#242938] dark:bg-[#151821]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <CompanyMark company={company} size="md" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-bold text-[#171923] dark:text-[#EEF0F4]">{company.name}</h2>
                <span className="font-mono text-xs text-[#7B8396]">{company.shortCode}</span>
              </div>
              <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">{company.sector}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <AvatarStack employees={members} max={5} />
            <button
              onClick={() => onOpenNewTask({ companyId })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add task for {company.shortCode}
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-[#F0F1F6] pt-4 sm:grid-cols-5 dark:border-[#212533]">
          <div>
            <p className="text-[11px] text-[#7B8396]">Active tasks</p>
            <p className="font-display text-lg font-bold text-[#171923] tabular-nums dark:text-[#EEF0F4]">{activeCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#7B8396]">Completed</p>
            <p className="font-display text-lg font-bold text-emerald-600 tabular-nums dark:text-emerald-400">{completedCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#7B8396]">Pending approvals</p>
            <p className="font-display text-lg font-bold text-amber-600 tabular-nums dark:text-amber-400">{awaitingCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#7B8396]">Overdue</p>
            <p className="font-display text-lg font-bold text-red-600 tabular-nums dark:text-red-400">{overdueCount}</p>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center justify-between text-[11px] text-[#7B8396]">
              <span>Progress</span>
              <span className="font-semibold text-[#171923] tabular-nums dark:text-[#EEF0F4]">{pct}%</span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#232836]">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: company.color }} />
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation + View Mode toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-1 dark:bg-[#191D28]">
          {[
            { id: 'tasks', label: 'Tasks & Board' },
            { id: 'approvals', label: `Approvals (${awaitingCount})` },
            { id: 'activity', label: `Activity History (${companyActivities.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                  : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'tasks' && (
          <div className="flex items-center gap-1 rounded-lg border border-[#E6E7EF] bg-white p-1 dark:border-[#242938] dark:bg-[#151821]">
            {[
              { id: 'board', label: 'Board', icon: Columns3 },
              { id: 'table', label: 'Table', icon: TableIcon },
              { id: 'calendar', label: 'Calendar', icon: CalendarIcon },
              { id: 'roadmap', label: 'Roadmap', icon: GanttChartSquare },
            ].map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  onClick={() => setViewMode(v.id as TaskViewMode)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    viewMode === v.id
                      ? 'bg-[#F4F2FE] text-[#4F3BB8] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                      : 'text-[#647087] hover:text-[#171923] dark:text-[#9AA3B5]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {subTab === 'tasks' && (
        <div className="space-y-4">
          <FilterBar filters={filters} onChange={setFilters} lockCompanyId={companyId} />
          {viewMode === 'board' && (
            <KanbanBoard
              tasks={filteredTasks}
              onSelectTask={onSelectTask}
              onQuickCreate={(status) => onOpenNewTask({ companyId, status })}
            />
          )}
          {viewMode === 'table' && (
            <TaskTable tasks={filteredTasks} onSelectTask={onSelectTask} onCreateTask={() => onOpenNewTask({ companyId })} />
          )}
          {viewMode === 'calendar' && <TaskCalendar tasks={filteredTasks} onSelectTask={onSelectTask} />}
          {viewMode === 'roadmap' && <TaskGanttRoadmap tasks={filteredTasks} onSelectTask={onSelectTask} />}
        </div>
      )}

      {subTab === 'approvals' && (
        <div className="space-y-3">
          {approvals.length === 0 ? (
            <div className="rounded-xl border border-[#E6E7EF] bg-white p-10 text-center text-xs text-[#7B8396] dark:border-[#242938] dark:bg-[#151821]">
              No approval records yet for {company.name}.
            </div>
          ) : (
            approvals.map((task) => {
              const owner = getEmployee(task.assignedToId);
              return (
                <button
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className="flex w-full items-center justify-between gap-4 rounded-xl border border-[#E6E7EF] bg-white p-4 text-left hover:border-[#C5C9DE] dark:border-[#242938] dark:bg-[#151821] cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar employee={owner} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#171923] dark:text-[#EEF0F4]">
                        {task.code} · {task.title}
                      </p>
                      <p className="text-xs text-[#7B8396]">
                        Assigned to {owner?.name} · {task.approvalHistory.length} recorded decision(s)
                      </p>
                    </div>
                  </div>
                  <StatusLabel status={task.status} />
                </button>
              );
            })
          )}
        </div>
      )}

      {subTab === 'activity' && (
        <div className="rounded-xl border border-[#E6E7EF] bg-white p-5 dark:border-[#242938] dark:bg-[#151821]">
          <div className="space-y-4">
            {companyActivities.map((act) => {
              const actor = getEmployee(act.actorId);
              return (
                <div key={act.id} className="flex items-start gap-3 border-b border-[#F2F3F7] pb-3.5 last:border-b-0 last:pb-0 dark:border-[#202432]">
                  <Avatar employee={actor} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#171923] dark:text-[#EEF0F4]">
                      <span className="font-semibold">{actor?.name}</span> ·{' '}
                      <span className="text-[#624CD4] dark:text-[#B7A9FA]">{ACTION_LABELS[act.action]}</span> ·{' '}
                      <button onClick={() => onSelectTask(act.taskId)} className="font-mono hover:underline cursor-pointer">
                        {act.taskCode}
                      </button>
                    </p>
                    <p className="mt-0.5 text-xs text-[#4B5565] dark:text-[#CBD5E1]">{act.summary}</p>
                    {act.comment && (
                      <p className="mt-1 text-[11px] italic text-[#647087] dark:text-[#9AA3B5]">&ldquo;{act.comment}&rdquo;</p>
                    )}
                    <p className="mt-1 text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(act.timestamp, tz)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

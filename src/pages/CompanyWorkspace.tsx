import React, { useMemo, useState } from 'react';
import { Calendar as CalendarIcon, Columns3, GanttChartSquare, Plus, Table as TableIcon } from 'lucide-react';
import { INITIAL_FILTERS, TaskFilters, TaskStatus, TaskViewMode } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { ACTION_LABELS, canAccessCompany, formatDateTime, isTaskOverdue } from '@/src/lib/utils';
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
  const { state, currentUser, getCompany, getEmployee } = useStore();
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

  if (!canAccessCompany(currentUser, companyId)) {
    return (
      <div className="mx-auto max-w-lg p-12 text-center space-y-2">
        <h2 className="font-display text-base font-semibold text-[#14151A] dark:text-[#EDEEF2]">
          Restricted company account
        </h2>
        <p className="text-xs text-[#6B7280] dark:text-[#8E95A8]">
          Your {currentUser.role} role is scoped to your assigned company workspace only. Contact a Manager if you need access to {company.name}.
        </p>
      </div>
    );
  }

  const completedCount = activeCompanyTasks.filter((t) => t.status === 'completed').length;
  const activeCount = activeCompanyTasks.filter((t) => t.status !== 'completed').length;
  const overdueCount = activeCompanyTasks.filter((t) => isTaskOverdue(t, tz)).length;
  const awaitingCount = activeCompanyTasks.filter((t) => t.status === 'under_review' || t.status === 'final_approval_pending').length;
  const pct = activeCompanyTasks.length === 0 ? 0 : Math.round((completedCount / activeCompanyTasks.length) * 100);

  return (
    <div className="mx-auto max-w-[1400px] space-y-6 p-5 lg:p-8">
      {/* Open Editorial Company Header */}
      <div className="space-y-5 border-b border-[#ECEEF2] pb-6 dark:border-[#1B1D24]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3.5">
            <CompanyMark company={company} size="md" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl font-semibold text-[#14151A] dark:text-[#EDEEF2]">{company.name}</h2>
                <span className="font-mono text-xs text-[#8C92A3]">{company.shortCode}</span>
              </div>
              <p className="text-xs text-[#6B7280] dark:text-[#8E95A8]">{company.sector}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <AvatarStack employees={members} max={5} />
            <button
              onClick={() => onOpenNewTask({ companyId })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add task
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 sm:grid-cols-5">
          <div>
            <p className="text-[11px] text-[#8C92A3]">Active</p>
            <p className="mt-0.5 font-display text-xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{activeCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#8C92A3]">Completed</p>
            <p className="mt-0.5 font-display text-xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{completedCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#8C92A3]">Awaiting review</p>
            <p className={`mt-0.5 font-display text-xl font-semibold tabular-nums ${awaitingCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[#14151A] dark:text-[#EDEEF2]'}`}>{awaitingCount}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#8C92A3]">Overdue</p>
            <p className={`mt-0.5 font-display text-xl font-semibold tabular-nums ${overdueCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-[#14151A] dark:text-[#EDEEF2]'}`}>{overdueCount}</p>
          </div>
          <div className="col-span-2 sm:col-span-1 flex flex-col justify-center">
            <div className="flex items-center justify-between text-[11px] text-[#8C92A3]">
              <span>Progress</span>
              <span className="font-medium text-[#14151A] tabular-nums dark:text-[#EDEEF2]">{pct}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF2] dark:bg-[#1E2028]">
              <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: company.color }} />
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation (minimalist underline tabs) + View Mode toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-5 border-b border-transparent">
          {[
            { id: 'tasks', label: 'Tasks' },
            { id: 'approvals', label: `Approvals (${awaitingCount})` },
            { id: 'activity', label: `Activity (${companyActivities.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`relative pb-1.5 text-xs font-medium transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'text-[#14151A] dark:text-[#EDEEF2]'
                  : 'text-[#6B7280] hover:text-[#14151A] dark:text-[#8E95A8]'
              }`}
            >
              {t.label}
              {subTab === t.id && (
                <span className="absolute inset-x-0 bottom-0 h-[1.5px] rounded-full bg-[#14151A] dark:bg-[#EDEEF2]" />
              )}
            </button>
          ))}
        </div>

        {subTab === 'tasks' && (
          <div className="flex items-center gap-1 rounded-lg border border-[#E6E8EE] bg-white p-0.5 dark:border-[#1F222C] dark:bg-[#111216]">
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

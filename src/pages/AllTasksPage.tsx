import React, { useMemo } from 'react';
import { Calendar as CalendarIcon, Columns3, GanttChartSquare, Table as TableIcon } from 'lucide-react';
import { TaskFilters, TaskStatus, TaskViewMode } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { filterAccessibleTasks, isTaskDueToday, isTaskOverdue } from '@/src/lib/utils';
import { FilterBar } from '@/src/components/tasks/FilterBar';
import { KanbanBoard } from '@/src/components/tasks/KanbanBoard';
import { TaskTable } from '@/src/components/tasks/TaskTable';
import { TaskCalendar } from '@/src/components/tasks/TaskCalendar';
import { TaskGanttRoadmap } from '@/src/components/tasks/TaskGanttRoadmap';

interface AllTasksPageProps {
  filters: TaskFilters;
  onFiltersChange: (next: TaskFilters) => void;
  globalSearch: string;
  viewMode: TaskViewMode;
  onViewModeChange: (mode: TaskViewMode) => void;
  onSelectTask: (taskId: string) => void;
  onOpenNewTask: (preset?: { status?: TaskStatus }) => void;
}

export function AllTasksPage({
  filters,
  onFiltersChange,
  globalSearch,
  viewMode,
  onViewModeChange,
  onSelectTask,
  onOpenNewTask,
}: AllTasksPageProps) {
  const { state, currentUser } = useStore();
  const tz = state.settings.timezone;

  const filteredTasks = useMemo(() => {
    const query = (filters.search || globalSearch).trim().toLowerCase();
    const recentCutoff = Date.now() - 24 * 60 * 60 * 1000;

    return filterAccessibleTasks(state.tasks, currentUser).filter((t) => {
      if (!filters.showArchived && t.archived) return false;
      if (query) {
        const hay = `${t.code} ${t.title} ${t.category} ${t.department} ${t.briefing}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (filters.companyId !== 'all' && t.companyId !== filters.companyId) return false;
      if (filters.employeeId !== 'all' && t.assignedToId !== filters.employeeId) return false;
      if (filters.department !== 'all' && t.department !== filters.department) return false;
      if (filters.category !== 'all' && t.category !== filters.category) return false;
      if (filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.priority !== 'all' && t.priority !== filters.priority) return false;
      if (filters.requestedById !== 'all' && t.requestedById !== filters.requestedById) return false;
      if (filters.reviewerId !== 'all' && t.reviewerId !== filters.reviewerId) return false;
      if (filters.deadlineFrom && t.deadline < filters.deadlineFrom) return false;
      if (filters.deadlineTo && t.deadline > filters.deadlineTo) return false;

      if (filters.quickFilter === 'my_tasks' && t.assignedToId !== currentUser.id) return false;
      if (filters.quickFilter === 'due_today' && !isTaskDueToday(t, tz)) return false;
      if (filters.quickFilter === 'overdue' && !isTaskOverdue(t, tz)) return false;
      if (
        filters.quickFilter === 'awaiting_approval' &&
        t.status !== 'under_review' &&
        t.status !== 'final_approval_pending'
      ) {
        return false;
      }
      if (filters.quickFilter === 'recently_updated' && new Date(t.updatedAt).getTime() < recentCutoff) {
        return false;
      }

      return true;
    });
  }, [state.tasks, filters, globalSearch, currentUser, tz]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-[#171923] dark:text-[#EEF0F4]">
            All Tasks <span className="ml-1 text-sm font-medium text-[#7B8396] tabular-nums">({filteredTasks.length})</span>
          </h2>
          <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
            Drag cards between stages to update workflow progress. Approval locks apply automatically.
          </p>
        </div>

        {/* View switcher: Board / Table / Calendar / Roadmap */}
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
                onClick={() => onViewModeChange(v.id as TaskViewMode)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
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
      </div>

      <FilterBar filters={filters} onChange={onFiltersChange} />

      {viewMode === 'board' && (
        <KanbanBoard
          tasks={filteredTasks}
          onSelectTask={onSelectTask}
          onQuickCreate={(status) => onOpenNewTask({ status })}
        />
      )}
      {viewMode === 'table' && (
        <TaskTable tasks={filteredTasks} onSelectTask={onSelectTask} onCreateTask={() => onOpenNewTask()} />
      )}
      {viewMode === 'calendar' && <TaskCalendar tasks={filteredTasks} onSelectTask={onSelectTask} />}
      {viewMode === 'roadmap' && <TaskGanttRoadmap tasks={filteredTasks} onSelectTask={onSelectTask} />}
    </div>
  );
}

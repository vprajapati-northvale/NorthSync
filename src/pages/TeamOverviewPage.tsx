import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Clock, X } from 'lucide-react';
import { Employee } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { ACTION_LABELS, formatDateTime, formatShortDate, isTaskOverdue } from '@/src/lib/utils';
import { Avatar, CompanyMark, StatusLabel } from '@/src/components/ui/Primitives';

interface TeamOverviewPageProps {
  onOpenTask: (taskId: string) => void;
}

export function TeamOverviewPage({ onOpenTask }: TeamOverviewPageProps) {
  const { state, currentUser, getCompany, updateEmployee } = useStore();
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [deptFilter, setDeptFilter] = useState('all');
  const [capacityDraft, setCapacityDraft] = useState<string>('40');
  const tz = state.settings.timezone;

  const canManageCapacity = currentUser.permissions.canManageUsers || currentUser.role === 'Director';

  const departments = useMemo(
    () => Array.from(new Set(state.employees.map((e) => e.department))),
    [state.employees]
  );

  const cards = useMemo(() => {
    const activeTasks = state.tasks.filter((t) => !t.archived);
    return state.employees
      .filter((e) => deptFilter === 'all' || e.department === deptFilter)
      .map((emp) => {
        const assigned = activeTasks.filter((t) => t.assignedToId === emp.id);
        const workingOn = assigned.filter((t) => t.status === 'in_progress');
        const pending = assigned.filter((t) => t.status === 'pending' || t.status === 'briefing' || t.status === 'changes_required');
        const upcoming = assigned.filter((t) => t.status !== 'completed' && !isTaskOverdue(t, tz));
        const awaitingApproval = activeTasks.filter(
          (t) =>
            (t.status === 'under_review' || t.status === 'final_approval_pending') &&
            (t.assignedToId === emp.id || t.reviewerId === emp.id)
        );
        const completed = assigned.filter((t) => t.status === 'completed');
        const overdue = assigned.filter((t) => isTaskOverdue(t, tz));
        const estRemaining = Number(
          assigned
            .filter((t) => t.status !== 'completed')
            .reduce((sum, t) => sum + Math.max(0, t.estimatedHours - t.actualHours), 0)
            .toFixed(1)
        );
        const capacity = Math.max(1, emp.weeklyCapacityHours || 40);
        const utilizationPct = Math.round((estRemaining / capacity) * 100);
        const capacityState: 'healthy' | 'near' | 'overloaded' =
          utilizationPct > 100 ? 'overloaded' : utilizationPct >= 80 ? 'near' : 'healthy';

        return {
          emp,
          assigned,
          workingOn,
          pending,
          upcoming,
          awaitingApproval,
          completed,
          overdue,
          estRemaining,
          capacity,
          utilizationPct,
          capacityState,
        };
      });
  }, [state.employees, state.tasks, deptFilter, tz]);

  const overloadedCount = cards.filter((c) => c.capacityState === 'overloaded').length;
  const nearCapacityCount = cards.filter((c) => c.capacityState === 'near').length;

  const selectedDetail = selectedEmp ? cards.find((c) => c.emp.id === selectedEmp.id) : null;
  const selectedActivities = selectedEmp
    ? state.activities.filter((a) => a.actorId === selectedEmp.id).slice(0, 15)
    : [];

  const handleOpenEmp = (emp: Employee) => {
    setSelectedEmp(emp);
    setCapacityDraft(String(emp.weeklyCapacityHours || 40));
  };

  const handleSaveCapacity = () => {
    if (!selectedEmp) return;
    const parsed = Math.max(1, Math.min(120, Math.round(Number(capacityDraft) || 40)));
    setCapacityDraft(String(parsed));
    updateEmployee(selectedEmp.id, { weeklyCapacityHours: parsed });
    setSelectedEmp((prev) => (prev ? { ...prev, weeklyCapacityHours: parsed } : prev));
  };

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 lg:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-bold text-[#171923] dark:text-[#EEF0F4]">Team Overview</h2>
          <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">
            Workload transparency and weekly capacity across companies and departments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overloadedCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              {overloadedCount} overloaded
            </span>
          )}
          {nearCapacityCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 tabular-nums">
              {nearCapacityCount} near capacity
            </span>
          )}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-[#E6E7EF] bg-white px-3 py-2 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#EEF0F4]"
          >
            <option value="all">All departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Employee Cards Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map(
          ({
            emp,
            workingOn,
            pending,
            upcoming,
            awaitingApproval,
            completed,
            overdue,
            estRemaining,
            capacity,
            utilizationPct,
            capacityState,
          }) => {
            const barColor =
              capacityState === 'overloaded'
                ? 'bg-red-500'
                : capacityState === 'near'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            const pctText =
              capacityState === 'overloaded'
                ? 'text-red-600 dark:text-red-400'
                : capacityState === 'near'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400';

            return (
              <button
                key={emp.id}
                onClick={() => handleOpenEmp(emp)}
                className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-all hover:shadow-sm dark:bg-[#151821] cursor-pointer ${
                  capacityState === 'overloaded'
                    ? 'border-red-200 hover:border-red-300 dark:border-red-500/35 dark:hover:border-red-500/55'
                    : 'border-[#E6E7EF] hover:border-[#C5C9DE] dark:border-[#242938] dark:hover:border-[#3A4258]'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-start gap-3">
                    <Avatar employee={emp} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                          {emp.name}
                        </h3>
                        {capacityState === 'overloaded' && (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                            <AlertTriangle className="h-3 w-3" />
                            Overloaded
                          </span>
                        )}
                        {capacityState === 'near' && (
                          <span className="inline-flex shrink-0 items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                            Near capacity
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs font-medium text-[#624CD4] dark:text-[#B7A9FA]">{emp.role}</p>
                      <p className="text-[11px] text-[#7B8396] dark:text-[#8E96AA]">{emp.department}</p>
                    </div>
                  </div>

                  {/* Assigned companies */}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {emp.companyIds.slice(0, 4).map((cid) => {
                      const c = getCompany(cid);
                      return (
                        <span
                          key={cid}
                          className="inline-flex items-center gap-1 rounded-md bg-[#F4F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#4B5565] dark:bg-[#1F2433] dark:text-[#CBD5E1]"
                        >
                          <CompanyMark company={c} size="xs" />
                          {c?.shortCode}
                        </span>
                      );
                    })}
                    {emp.companyIds.length > 4 && (
                      <span className="text-[10px] text-[#7B8396]">+{emp.companyIds.length - 4}</span>
                    )}
                  </div>

                  {/* Currently working on */}
                  <div className="mt-3 rounded-lg bg-[#FAFBFD] p-2.5 dark:bg-[#191D28]">
                    <p className="text-[10px] font-medium text-[#7B8396]">Currently working on</p>
                    <p className="mt-0.5 truncate text-xs font-medium text-[#171923] dark:text-[#EEF0F4]">
                      {workingOn[0] ? `${workingOn[0].code} · ${workingOn[0].title}` : 'No active in-progress task'}
                    </p>
                  </div>
                </div>

                <div className="mt-3.5 w-full space-y-2.5 border-t border-[#F1F2F7] pt-3 dark:border-[#212533]">
                  {/* Capacity bar */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#647087] dark:text-[#9AA3B5]">
                        <Clock className="h-3 w-3" /> Weekly capacity
                      </span>
                      <span className={`font-semibold ${pctText}`}>
                        {estRemaining}h / {capacity}h ({utilizationPct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#232838]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.min(100, utilizationPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center tabular-nums">
                    <div>
                      <p className="text-[10px] text-[#7B8396]">Pending</p>
                      <p className="text-xs font-bold text-[#171923] dark:text-[#EEF0F4]">{pending.length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7B8396]">Due soon</p>
                      <p className="text-xs font-bold text-[#171923] dark:text-[#EEF0F4]">{upcoming.length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7B8396]">Review</p>
                      <p className="text-xs font-bold text-amber-600 dark:text-amber-400">{awaitingApproval.length}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#7B8396]">Done</p>
                      <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{completed.length}</p>
                    </div>
                  </div>

                  {overdue.length > 0 && (
                    <div className="flex items-center justify-end text-[11px] tabular-nums">
                      <span className="font-semibold text-red-600 dark:text-red-400">{overdue.length} overdue</span>
                    </div>
                  )}
                </div>
              </button>
            );
          }
        )}
      </div>

      {/* Detailed Employee Drawer */}
      {selectedEmp && selectedDetail && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => setSelectedEmp(null)} />
          <div className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-[#E6E7EF] bg-white shadow-2xl dark:border-[#242938] dark:bg-[#141720]">
            <div className="flex items-center justify-between border-b border-[#F0F1F6] px-5 py-4 dark:border-[#212533]">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar employee={selectedEmp} size="md" />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-base font-bold text-[#171923] dark:text-[#EEF0F4]">
                    {selectedEmp.name}
                  </h3>
                  <p className="truncate text-xs text-[#647087] dark:text-[#9AA3B5]">
                    {selectedEmp.role} · {selectedEmp.department}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedEmp(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Close drawer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-6">
              {/* Capacity Summary & Manager Editor */}
              <div className="rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] p-4 space-y-3 dark:border-[#232836] dark:bg-[#191D28]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">Weekly Workload Capacity</p>
                    <p className="text-[11px] text-[#647087] dark:text-[#9AA3B5] tabular-nums">
                      {selectedDetail.estRemaining}h estimated remaining against {selectedDetail.capacity}h weekly target ({selectedDetail.utilizationPct}%)
                    </p>
                  </div>
                  {selectedDetail.capacityState === 'overloaded' && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Overloaded
                    </span>
                  )}
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6E8F0] dark:bg-[#232838]">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      selectedDetail.capacityState === 'overloaded'
                        ? 'bg-red-500'
                        : selectedDetail.capacityState === 'near'
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, selectedDetail.utilizationPct)}%` }}
                  />
                </div>

                {canManageCapacity && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-[#E8EAF2] pt-3 dark:border-[#252B3B]">
                    <label htmlFor="emp-capacity-input" className="text-[11px] font-medium text-[#4B5565] dark:text-[#CBD5E1]">
                      Weekly target (hours):
                    </label>
                    <input
                      id="emp-capacity-input"
                      type="number"
                      min={1}
                      max={120}
                      value={capacityDraft}
                      onChange={(e) => setCapacityDraft(e.target.value)}
                      className="w-20 rounded-lg border border-[#DCE0EC] bg-white px-2.5 py-1 text-xs tabular-nums text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#2E3548] dark:bg-[#141720] dark:text-[#EEF0F4]"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCapacity}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#624CD4] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Save
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2.5 text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                  Assigned Tasks ({selectedDetail.assigned.length})
                </h4>
                <div className="space-y-2">
                  {selectedDetail.assigned.length === 0 ? (
                    <p className="text-xs text-[#7B8396]">No active tasks assigned.</p>
                  ) : (
                    selectedDetail.assigned.map((task) => {
                      const comp = getCompany(task.companyId);
                      return (
                        <button
                          key={task.id}
                          onClick={() => {
                            setSelectedEmp(null);
                            onOpenTask(task.id);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] p-3 text-left hover:border-[#7661E2]/40 dark:border-[#232836] dark:bg-[#191D28] cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                              {task.code} · {task.title}
                            </p>
                            <p className="text-[11px] text-[#7B8396]">
                              {comp?.name} · Due {formatShortDate(task.deadline)}
                            </p>
                          </div>
                          <StatusLabel status={task.status} compact />
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <h4 className="mb-2.5 text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                  Recent Activity History
                </h4>
                <div className="space-y-3">
                  {selectedActivities.length === 0 ? (
                    <p className="text-xs text-[#7B8396]">No recent actions logged.</p>
                  ) : (
                    selectedActivities.map((act) => (
                      <div key={act.id} className="border-b border-[#F2F3F7] pb-2.5 text-xs last:border-b-0 dark:border-[#202432]">
                        <p className="font-medium text-[#171923] dark:text-[#EEF0F4]">
                          {ACTION_LABELS[act.action]} · <span className="font-mono text-[#624CD4]">{act.taskCode}</span>
                        </p>
                        <p className="mt-0.5 text-[#4B5565] dark:text-[#CBD5E1]">{act.summary}</p>
                        <p className="mt-0.5 text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(act.timestamp, tz)}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

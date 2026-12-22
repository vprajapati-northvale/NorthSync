import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Clock, Trash2, X } from 'lucide-react';
import { Employee } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { ACTION_LABELS, filterAccessibleTasks, formatDateTime, formatShortDate, isManagerOrDirector, isTaskOverdue } from '@/src/lib/utils';
import { Avatar, CompanyMark, StatusLabel } from '@/src/components/ui/Primitives';
import { AccessManagementPanel } from '@/src/components/team/AccessManagementPanel';

interface TeamOverviewPageProps {
  onOpenTask: (taskId: string) => void;
}

export function TeamOverviewPage({ onOpenTask }: TeamOverviewPageProps) {
  const { state, currentUser, authUser, getCompany, updateEmployee, removeMember } = useStore();
  const [selectedEmp, setSelectedEmp] = useState<Employee | null>(null);
  const [deptFilter, setDeptFilter] = useState('all');
  const [capacityDraft, setCapacityDraft] = useState<string>('40');
  const [confirmRemove, setConfirmRemove] = useState(false);
  const tz = state.settings.timezone;

  const canManageCapacity = isManagerOrDirector(currentUser);

  const approvedEmployees = useMemo(
    () => state.employees.filter((e) => e.accessStatus !== 'pending' && e.accessStatus !== 'rejected'),
    [state.employees]
  );

  const departments = useMemo(
    () => Array.from(new Set(approvedEmployees.map((e) => e.department))),
    [approvedEmployees]
  );

  const cards = useMemo(() => {
    const activeTasks = filterAccessibleTasks(state.tasks, currentUser).filter((t) => !t.archived);
    return approvedEmployees
      .filter((e) => deptFilter === 'all' || e.department === deptFilter)
      .map((emp) => {
        const assigned = activeTasks.filter((t) => t.assignedToId === emp.id);
        const workingOn = assigned.filter((t) => t.status === 'in_progress' || t.status === 'content_writing');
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
  }, [approvedEmployees, state.tasks, currentUser, deptFilter, tz]);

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
    <div className="mx-auto max-w-[1360px] space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            Team
          </h2>
          <p className="mt-1 text-xs text-[#8A909E]">
            Workload transparency, access approvals, and company CA/CS assignments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {overloadedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 dark:text-red-400 tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              {overloadedCount} overloaded
            </span>
          )}
          {nearCapacityCount > 0 && (
            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
              {nearCapacityCount} near capacity
            </span>
          )}
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2]"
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

      {/* Access Lounge approvals & Company CA/CS Assignments (Managers/Directors only) */}
      <AccessManagementPanel showMatrix />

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
                className={`flex flex-col justify-between rounded-xl border bg-white p-4 text-left transition-colors dark:bg-[#111216] cursor-pointer ${
                  capacityState === 'overloaded'
                    ? 'border-red-200 hover:border-red-300 dark:border-red-500/30 dark:hover:border-red-500/50'
                    : 'border-[#ECEEF2] hover:border-[#D2D6E2] dark:border-[#1B1D24] dark:hover:border-[#2A2E3A]'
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
          <div className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]" onClick={() => { setSelectedEmp(null); setConfirmRemove(false); }} />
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
                onClick={() => { setSelectedEmp(null); setConfirmRemove(false); }}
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
                      className="inline-flex items-center gap-1 rounded-lg bg-[#14151A] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#23252E] dark:bg-[#EDEEF2] dark:text-[#111216] cursor-pointer"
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

              {canManageCapacity &&
                selectedEmp.id !== currentUser.id &&
                (!authUser || selectedEmp.id !== authUser.uid) &&
                (selectedEmp.role !== 'Director' ||
                  currentUser.role === 'Director' ||
                  authUser?.email === 'vprajapati@northvale.ae' ||
                  currentUser.permissions.canManageCompanies) && (
                  <div className="rounded-xl border border-red-200/80 bg-red-50/40 p-4 dark:border-red-500/25 dark:bg-red-500/5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-red-700 dark:text-red-300">Remove member &amp; access</p>
                        <p className="text-[11px] text-red-600/80 dark:text-red-300/75">
                          Deletes this profile and revokes workspace access immediately.
                        </p>
                      </div>
                      {confirmRemove ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await removeMember(selectedEmp.id);
                              if (ok) {
                                setConfirmRemove(false);
                                setSelectedEmp(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemove(false)}
                            className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4B5565] dark:border-[#2A3042] dark:bg-[#191D28] dark:text-[#CBD5E1] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-transparent dark:text-red-300 dark:hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

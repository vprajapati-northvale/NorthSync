import React, { useMemo, useState } from 'react';
import { AlertCircle, BellRing, CheckCircle2, ClipboardCheck, Clock, RotateCcw, ShieldAlert } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import { filterAccessibleTasks, formatDateTime, formatShortDate, getHoursInStage } from '@/src/lib/utils';
import { Avatar, CompanyMark, EmptyState, PrioritySignal, StatusLabel } from '@/src/components/ui/Primitives';

interface ApprovalsPageProps {
  onOpenTask: (taskId: string) => void;
}

export function ApprovalsPage({ onOpenTask }: ApprovalsPageProps) {
  const {
    state,
    currentUser,
    getCompany,
    getEmployee,
    reviewTask,
    bulkApproveTasks,
    bulkRequestChangesTasks,
    nudgeTaskReviewer,
    escalateOverdueApprovals,
  } = useStore();
  const [tab, setTab] = useState<'awaiting_me' | 'submitted' | 'approved' | 'changes'>('awaiting_me');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkComment, setBulkComment] = useState('');
  const tz = state.settings.timezone;
  const slaHours = Math.max(1, state.settings.stalledApprovalHours || 24);

  const queues = useMemo(() => {
    const active = filterAccessibleTasks(state.tasks, currentUser).filter((t) => !t.archived);
    const awaitingMe = active.filter(
      (t) =>
        (t.status === 'under_review' || t.status === 'final_approval_pending') &&
        (t.reviewerId === currentUser.id || (currentUser.permissions.canApproveFinal && t.status === 'final_approval_pending'))
    );
    const submitted = active.filter(
      (t) =>
        (t.status === 'under_review' || t.status === 'final_approval_pending') &&
        (t.assignedToId === currentUser.id || t.requestedById === currentUser.id)
    );
    const approved = active.filter(
      (t) => t.approvalStatus === 'approved' || t.status === 'approved' || t.approvalHistory.some((a) => a.decision === 'approved')
    );
    const changes = active.filter(
      (t) => t.status === 'changes_required' || t.approvalStatus === 'changes_requested'
    );
    const breachedCount = active.filter(
      (t) =>
        (t.status === 'under_review' || t.status === 'final_approval_pending') &&
        getHoursInStage(t.stageEnteredAt) >= slaHours
    ).length;
    return { awaitingMe, submitted, approved, changes, breachedCount };
  }, [state.tasks, currentUser, slaHours]);

  const activeList =
    tab === 'awaiting_me'
      ? queues.awaitingMe
      : tab === 'submitted'
        ? queues.submitted
        : tab === 'approved'
          ? queues.approved
          : queues.changes;

  const selectableIds = useMemo(() => {
    return activeList
      .filter(
        (task) =>
          (task.status === 'under_review' || task.status === 'final_approval_pending') &&
          (currentUser.permissions.canApproveFinal || task.reviewerId === currentUser.id)
      )
      .map((t) => t.id);
  }, [activeList, currentUser]);

  const validSelectedIds = selectedIds.filter((id) => selectableIds.includes(id));
  const allSelected = selectableIds.length > 0 && validSelectedIds.length === selectableIds.length;

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableIds);
    }
  };

  const toggleSelect = (taskId: string) => {
    setSelectedIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const handleBulkApprove = () => {
    if (validSelectedIds.length === 0) return;
    const count = bulkApproveTasks(validSelectedIds, bulkComment.trim());
    if (count > 0) {
      setSelectedIds([]);
      setBulkComment('');
    }
  };

  const handleBulkRequestChanges = () => {
    if (validSelectedIds.length === 0) return;
    const count = bulkRequestChangesTasks(validSelectedIds, bulkComment.trim());
    if (count > 0) {
      setSelectedIds([]);
      setBulkComment('');
    }
  };

  const handleDecision = (taskId: string, decision: 'approved' | 'changes_requested') => {
    const comment = comments[taskId] || '';
    reviewTask(taskId, decision, comment);
    setComments((prev) => ({ ...prev, [taskId]: '' }));
    setSelectedIds((prev) => prev.filter((id) => id !== taskId));
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            Approvals
          </h2>
          <p className="mt-1 text-xs text-[#8A909E]">
            SLA target: {slaHours}h per review · Overdue reviews automatically alert reviewers and Directors.
          </p>
        </div>

        <button
          type="button"
          onClick={() => escalateOverdueApprovals({ silent: false })}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14151A] transition-colors hover:bg-[#F5F6F8] dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2] dark:hover:bg-[#181A22] cursor-pointer"
        >
          <ShieldAlert className={`h-3.5 w-3.5 ${queues.breachedCount > 0 ? 'text-red-500' : 'text-[#8A909E]'}`} />
          <span>Run SLA escalation</span>
          {queues.breachedCount > 0 && (
            <span className="ml-0.5 font-mono text-[11px] font-semibold text-red-600 dark:text-red-400 tabular-nums">
              {queues.breachedCount}
            </span>
          )}
        </button>
      </div>

      {/* Underline tabs */}
      <div className="flex flex-wrap items-center gap-5 border-b border-[#ECEEF2] dark:border-[#1B1D24]">
        {[
          { id: 'awaiting_me', label: 'Awaiting my review', count: queues.awaitingMe.length },
          { id: 'submitted', label: 'Submitted', count: queues.submitted.length },
          { id: 'approved', label: 'Approved', count: queues.approved.length },
          { id: 'changes', label: 'Changes requested', count: queues.changes.length },
        ].map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id as typeof tab);
                setSelectedIds([]);
              }}
              className={`relative pb-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'text-[#14151A] dark:text-[#EDEEF2]'
                  : 'text-[#8A909E] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
              }`}
            >
              {t.label}{' '}
              <span className="ml-1 font-mono text-[11px] text-[#8A909E] tabular-nums">{t.count}</span>
              {active && <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#14151A] dark:bg-[#EDEEF2]" />}
            </button>
          );
        })}
      </div>

      {/* Bulk actions bar */}
      {selectableIds.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#ECEEF2] bg-white px-4 py-3 lg:flex-row lg:items-center lg:justify-between dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#14151A] dark:text-[#EDEEF2] cursor-pointer">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-3.5 w-3.5 rounded border-[#CBD5E1] text-[#14151A] focus:ring-[#624CD4]"
              />
              <span>Select all ({selectableIds.length})</span>
            </label>
            {validSelectedIds.length > 0 && (
              <span className="font-mono text-[11px] text-[#624CD4] tabular-nums dark:text-[#A99BFF]">
                {validSelectedIds.length} selected
              </span>
            )}
          </div>

          <div className="flex flex-1 flex-col gap-2 lg:max-w-2xl sm:flex-row sm:items-center sm:justify-end">
            <input
              type="text"
              value={bulkComment}
              onChange={(e) => setBulkComment(e.target.value)}
              disabled={validSelectedIds.length === 0}
              placeholder="Note applied to selected reviews..."
              className="flex-1 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-3 py-1.5 text-xs focus:border-[#624CD4] focus:bg-white focus:outline-none disabled:opacity-50 dark:border-[#1F222C] dark:bg-[#0C0D10] dark:text-[#EDEEF2]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleBulkRequestChanges}
                disabled={validSelectedIds.length === 0}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-40 whitespace-nowrap dark:border-[#1F222C] dark:bg-[#111216] dark:text-red-400 dark:hover:bg-red-500/10 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Request changes
              </button>
              <button
                type="button"
                onClick={handleBulkApprove}
                disabled={validSelectedIds.length === 0}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#23252E] disabled:opacity-40 whitespace-nowrap dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve selected ({validSelectedIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {activeList.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No items in this queue"
          description="Submitted content, designs, websites, and compliance filings awaiting review will appear here."
        />
      ) : (
        <div className="divide-y divide-[#ECEEF2] overflow-hidden rounded-xl border border-[#ECEEF2] bg-white dark:divide-[#1B1D24] dark:border-[#1B1D24] dark:bg-[#111216]">
          {activeList.map((task) => {
            const comp = getCompany(task.companyId);
            const owner = getEmployee(task.assignedToId);
            const requester = getEmployee(task.requestedById);
            const reviewer = getEmployee(task.reviewerId);
            const isPendingApproval =
              task.status === 'under_review' || task.status === 'final_approval_pending';
            const canDecide =
              currentUser.permissions.canApproveFinal || task.reviewerId === currentUser.id;
            const showActionBar = isPendingApproval && canDecide;
            const isSelected = validSelectedIds.includes(task.id);

            const hrsInStage = getHoursInStage(task.stageEnteredAt);
            const slaBreached = isPendingApproval && hrsInStage >= slaHours;
            const slaDelta = Math.round(Math.abs(hrsInStage - slaHours));

            return (
              <div
                key={task.id}
                className={`p-5 transition-colors ${
                  isSelected ? 'bg-[#F8F7FE] dark:bg-[#161522]' : ''
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    {showActionBar && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(task.id)}
                        aria-label={`Select ${task.title}`}
                        className="mt-1 h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] text-[#14151A] focus:ring-[#624CD4] cursor-pointer"
                      />
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8A909E]">
                        <CompanyMark company={comp} size="xs" />
                        <span className="font-medium text-[#4B5565] dark:text-[#CBD5E1]">{comp?.name}</span>
                        <span>·</span>
                        <span className="font-mono">{task.code}</span>
                        <span>·</span>
                        <span>{task.category}</span>
                        {task.materiallyChangedSinceApproval && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                              <AlertCircle className="h-3 w-3" /> Edited since approval
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        onClick={() => onOpenTask(task.id)}
                        className="text-left font-display text-[15px] font-semibold text-[#14151A] hover:text-[#624CD4] dark:text-[#EDEEF2] cursor-pointer"
                      >
                        {task.title}
                      </button>

                      <p className="text-xs leading-relaxed text-[#6B7280] dark:text-[#8E95A5] line-clamp-2">
                        {task.briefing}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
                    <StatusLabel status={task.status} />
                    <div className="flex items-center gap-2">
                      <PrioritySignal priority={task.priority} />
                      <span className="text-[11px] text-[#8A909E] tabular-nums">Due {formatShortDate(task.deadline)}</span>
                    </div>
                    {isPendingApproval && (
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
                          slaBreached
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[#8A909E]'
                        }`}
                      >
                        <Clock className="h-3 w-3" />
                        {slaBreached
                          ? `SLA breached · ${Math.max(1, slaDelta)}h overdue`
                          : `${slaDelta}h left in SLA`}
                      </span>
                    )}
                  </div>
                </div>

                {/* Accountability chain */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B7280] dark:text-[#8E95A5]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar employee={requester} size="xs" />
                      <span className="text-[#8A909E]">By</span>{' '}
                      <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">{requester?.name}</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar employee={owner} size="xs" />
                      <span className="text-[#8A909E]">Submitted</span>{' '}
                      <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">{owner?.name}</span>
                    </span>
                    {reviewer && (
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar employee={reviewer} size="xs" />
                        <span className="text-[#8A909E]">Reviewer</span>{' '}
                        <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">{reviewer?.name}</span>
                      </span>
                    )}
                  </div>

                  {isPendingApproval && (
                    <button
                      type="button"
                      onClick={() => nudgeTaskReviewer(task.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-2.5 py-1 text-[11px] font-medium text-[#4B5565] transition-colors hover:text-[#14151A] dark:border-[#1F222C] dark:bg-[#161820] dark:text-[#CBD5E1] cursor-pointer"
                    >
                      <BellRing className="h-3 w-3" />
                      Nudge
                    </button>
                  )}
                </div>

                {/* Prior approval history */}
                {task.approvalHistory.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-l-2 border-[#ECEEF2] pl-3 dark:border-[#1F222C]">
                    {task.approvalHistory.slice(0, 2).map((rec) => {
                      const appEmp = getEmployee(rec.approverId);
                      return (
                        <div key={rec.id} className="flex items-start justify-between gap-2 text-[11px]">
                          <div className="flex items-start gap-2">
                            {rec.decision === 'approved' ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 mt-0.5" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5 shrink-0 text-red-500 mt-0.5" />
                            )}
                            <div>
                              <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">{appEmp?.name}</span>{' '}
                              <span className="text-[#8A909E]">
                                {rec.decision === 'approved' ? 'approved' : 'requested changes on'} {rec.stage}
                              </span>
                              {rec.comment && (
                                <p className="mt-0.5 italic text-[#6B7280] dark:text-[#9CA3B2]">&ldquo;{rec.comment}&rdquo;</p>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 text-[#8A909E] tabular-nums">{formatDateTime(rec.timestamp, tz)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Decision actions */}
                {showActionBar && (
                  <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={comments[task.id] || ''}
                      onChange={(e) => setComments((prev) => ({ ...prev, [task.id]: e.target.value }))}
                      placeholder="Optional note or change feedback..."
                      className="flex-1 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-3 py-1.5 text-xs focus:border-[#624CD4] focus:bg-white focus:outline-none dark:border-[#1F222C] dark:bg-[#0C0D10] dark:text-[#EDEEF2]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleDecision(task.id, 'changes_requested')}
                        className="rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-[#1F222C] dark:bg-[#111216] dark:text-red-400 dark:hover:bg-red-500/10 cursor-pointer"
                      >
                        Request changes
                      </button>
                      <button
                        onClick={() => handleDecision(task.id, 'approved')}
                        className="rounded-lg bg-[#14151A] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#23252E] dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
                      >
                        Approve
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

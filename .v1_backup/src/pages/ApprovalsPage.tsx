import React, { useMemo, useState } from 'react';
import { AlertCircle, BellRing, CheckCircle2, ClipboardCheck, RotateCcw } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';
import { formatDateTime, formatShortDate } from '@/src/lib/utils';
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
  } = useStore();
  const [tab, setTab] = useState<'awaiting_me' | 'submitted' | 'approved' | 'changes'>('awaiting_me');
  const [comments, setComments] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkComment, setBulkComment] = useState('');
  const tz = state.settings.timezone;

  const queues = useMemo(() => {
    const active = state.tasks.filter((t) => !t.archived);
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
    return { awaitingMe, submitted, approved, changes };
  }, [state.tasks, currentUser]);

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
    <div className="mx-auto max-w-[1280px] space-y-5 p-4 lg:p-6">
      <div>
        <h2 className="font-display text-xl font-bold text-[#171923] dark:text-[#EEF0F4]">Approvals Centre</h2>
        <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">
          Tasks marked with mandatory approval cannot be completed until signed off. Material edits after approval automatically trigger re-review.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#EEF0F5] p-1 w-fit dark:bg-[#191D28]">
        {[
          { id: 'awaiting_me', label: 'Awaiting my approval', count: queues.awaitingMe.length },
          { id: 'submitted', label: 'Submitted for approval', count: queues.submitted.length },
          { id: 'approved', label: 'Approved', count: queues.approved.length },
          { id: 'changes', label: 'Changes requested', count: queues.changes.length },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setTab(t.id as typeof tab);
              setSelectedIds([]);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]'
                : 'text-[#606A7E] hover:text-[#171923] dark:text-[#96A0B5]'
            }`}
          >
            {t.label} <span className="ml-1 tabular-nums opacity-70">({t.count})</span>
          </button>
        ))}
      </div>

      {/* Bulk approve & request changes bar */}
      {selectableIds.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-[#E6E7EF] bg-white p-3.5 lg:flex-row lg:items-center lg:justify-between dark:border-[#242938] dark:bg-[#151821]">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#171923] dark:text-[#EEF0F4] cursor-pointer">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-[#CBD5E1] text-[#624CD4] focus:ring-[#7661E2]"
              />
              <span>Select all pending ({selectableIds.length})</span>
            </label>
            {validSelectedIds.length > 0 && (
              <span className="text-xs font-medium text-[#624CD4] tabular-nums dark:text-[#B7A9FA]">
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
              placeholder="Note or change feedback applied to selected reviews..."
              className="flex-1 rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-1.5 text-xs focus:border-[#7661E2] focus:bg-white focus:outline-none disabled:opacity-50 dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleBulkRequestChanges}
                disabled={validSelectedIds.length === 0}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-40 whitespace-nowrap dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Request changes
              </button>
              <button
                type="button"
                onClick={handleBulkApprove}
                disabled={validSelectedIds.length === 0}
                className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-40 whitespace-nowrap cursor-pointer"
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
          title="No items in this approval queue"
          description="When teammates submit content, designs, websites, or compliance filings for review, they will appear here with full audit context."
        />
      ) : (
        <div className="space-y-3.5">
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

            return (
              <div
                key={task.id}
                className={`rounded-xl border bg-white p-5 transition-colors dark:bg-[#151821] ${
                  isSelected
                    ? 'border-[#7661E2] bg-[#FAF9FF] dark:border-[#7661E2]/70 dark:bg-[#191B29]'
                    : 'border-[#E6E7EF] dark:border-[#242938]'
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
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[#CBD5E1] text-[#624CD4] focus:ring-[#7661E2] cursor-pointer"
                      />
                    )}
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#7B8396]">
                        <CompanyMark company={comp} size="xs" />
                        <span className="font-medium text-[#4B5565] dark:text-[#CBD5E1]">{comp?.name}</span>
                        <span>·</span>
                        <span className="font-mono">{task.code}</span>
                        <span>·</span>
                        <span>{task.category}</span>
                        {task.materiallyChangedSinceApproval && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                              <AlertCircle className="h-3 w-3" /> Materially edited since approval
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        onClick={() => onOpenTask(task.id)}
                        className="text-left font-display text-[15px] font-bold text-[#171923] hover:text-[#624CD4] dark:text-[#EEF0F4] cursor-pointer"
                      >
                        {task.title}
                      </button>

                      <p className="text-xs leading-relaxed text-[#647087] dark:text-[#9AA3B5] line-clamp-2">
                        {task.briefing}
                      </p>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end gap-2 shrink-0">
                    <StatusLabel status={task.status} />
                    <PrioritySignal priority={task.priority} />
                    <span className="text-[11px] text-[#7B8396] tabular-nums">Due {formatShortDate(task.deadline)}</span>
                  </div>
                </div>

                {/* Metadata chain */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F2F7] pt-3 text-xs text-[#647087] dark:border-[#212533] dark:text-[#9AA3B5]">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar employee={requester} size="xs" />
                      Requested by <strong className="font-medium text-[#171923] dark:text-[#EEF0F4]">{requester?.name}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Avatar employee={owner} size="xs" />
                      Submitted by <strong className="font-medium text-[#171923] dark:text-[#EEF0F4]">{owner?.name}</strong>
                    </span>
                    {reviewer && (
                      <span className="inline-flex items-center gap-1.5">
                        <Avatar employee={reviewer} size="xs" />
                        Reviewer: <strong className="font-medium text-[#171923] dark:text-[#EEF0F4]">{reviewer?.name}</strong>
                      </span>
                    )}
                  </div>

                  {isPendingApproval && (
                    <button
                      type="button"
                      onClick={() => nudgeTaskReviewer(task.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
                    >
                      <BellRing className="h-3 w-3" />
                      Nudge reviewer
                    </button>
                  )}
                </div>

                {/* Prior approval history */}
                {task.approvalHistory.length > 0 && (
                  <div className="mt-3 space-y-1.5 rounded-lg bg-[#FAFBFD] p-3 dark:bg-[#191D28]">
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
                              <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{appEmp?.name}</span>{' '}
                              <span className="text-[#647087]">
                                {rec.decision === 'approved' ? 'approved' : 'requested changes on'} {rec.stage}
                              </span>
                              {rec.comment && (
                                <p className="mt-0.5 italic text-[#4B5565] dark:text-[#CBD5E1]">&ldquo;{rec.comment}&rdquo;</p>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 text-[#8B93A7] tabular-nums">{formatDateTime(rec.timestamp, tz)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Decision actions */}
                {showActionBar && (
                  <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={comments[task.id] || ''}
                      onChange={(e) => setComments((prev) => ({ ...prev, [task.id]: e.target.value }))}
                      placeholder="Optional approval note or change feedback..."
                      className="flex-1 rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:bg-white focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleDecision(task.id, 'changes_requested')}
                        className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 cursor-pointer"
                      >
                        Request changes
                      </button>
                      <button
                        onClick={() => handleDecision(task.id, 'approved')}
                        className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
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

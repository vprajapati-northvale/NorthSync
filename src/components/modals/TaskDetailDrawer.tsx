import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArchiveRestore,
  ArrowRight,
  ArrowRightLeft,
  BookmarkPlus,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Lock,
  MessageSquare,
  Paperclip,
  Pause,
  Pencil,
  Pin,
  PinOff,
  Play,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Department, TaskComment, TaskPriority, TaskStatus } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  ACTION_LABELS,
  DEPARTMENTS,
  formatDateTime,
  formatDurationInStage,
  formatShortDate,
  getTaskSubtaskProgress,
  isTaskOverdue,
  STATUS_META,
  STATUS_ORDER,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, PrioritySignal, StatusLabel } from '@/src/components/ui/Primitives';
import { CalendarSyncModal } from '@/src/components/modals/CalendarSyncModal';

interface TaskDetailDrawerProps {
  taskId: string | null;
  onClose: () => void;
}

export function TaskDetailDrawer({ taskId, onClose }: TaskDetailDrawerProps) {
  const {
    state,
    currentUser,
    getCompany,
    getEmployee,
    updateTask,
    moveTaskStatus,
    handoverTask,
    reviewTask,
    archiveTask,
    restoreTask,
    duplicateTask,
    saveTaskAsTemplate,
    toggleTaskBlocker,
    addSubtask,
    updateSubtask,
    updateSubtaskStatus,
    deleteSubtask,
    addSubtaskComment,
    addComment,
    togglePinComment,
    markCommentsRead,
    addAttachment,
    startTimer,
    pauseTimer,
    resumeTimer,
  } = useStore();

  const [tab, setTab] = useState<'details' | 'comments' | 'approvals' | 'activity'>('details');
  const [subtasksExpanded, setSubtasksExpanded] = useState(true);
  const [newSubTitle, setNewSubTitle] = useState('');
  const [newSubAssignee, setNewSubAssignee] = useState('');
  const [subCommentText, setSubCommentText] = useState<Record<string, string>>({});

  // Inline editing states (never write on every keystroke)
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [editingBriefing, setEditingBriefing] = useState(false);
  const [draftBriefing, setDraftBriefing] = useState('');
  const [editingHours, setEditingHours] = useState(false);
  const [draftHours, setDraftHours] = useState('');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [draftSubTitle, setDraftSubTitle] = useState('');
  const [draftSubAssignee, setDraftSubAssignee] = useState('');
  const [draftSubDeadline, setDraftSubDeadline] = useState('');
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [calSyncOpen, setCalSyncOpen] = useState(false);

  // Comment state
  const [commentText, setCommentText] = useState('');
  const [commentType, setCommentType] = useState<TaskComment['type']>('comment');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [replyToId, setReplyToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Attachment state
  const [attLabel, setAttLabel] = useState('');
  const [attUrl, setAttUrl] = useState('');
  const [showAttForm, setShowAttForm] = useState(false);

  // Handover panel
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverAction, setHandoverAction] = useState<'submit_review' | 'request_approval' | 'assign_next' | 'return_changes' | 'complete_stage' | 'mark_published'>('submit_review');
  const [handoverTarget, setHandoverTarget] = useState('');
  const [handoverComment, setHandoverComment] = useState('');
  const [publishLink, setPublishLink] = useState('');

  // Approval decision inline
  const [approvalFeedback, setApprovalFeedback] = useState('');

  const task = taskId ? state.tasks.find((t) => t.id === taskId) : undefined;

  useEffect(() => {
    if (tab !== 'comments' || !taskId || !task) return;
    const hasUnread = task.comments.some((c) => {
      const readBy = Array.isArray(c.readBy) ? c.readBy : [c.authorId];
      return !readBy.includes(currentUser.id);
    });
    if (hasUnread) {
      markCommentsRead(task.id);
    }
  }, [tab, taskId, task?.comments.length, currentUser.id, markCommentsRead]);

  if (!taskId || !task) return null;

  const tz = state.settings.timezone;
  const company = getCompany(task.companyId);
  const requester = getEmployee(task.requestedById);
  const assignee = getEmployee(task.assignedToId);
  const reviewer = getEmployee(task.reviewerId);
  const nextEmp = getEmployee(task.nextAssigneeId);
  const previousAssignees = task.previousAssigneeIds.map((id) => getEmployee(id)).filter(Boolean);
  const overdue = isTaskOverdue(task, tz);
  const subProgress = getTaskSubtaskProgress(task);
  const taskActivities = state.activities.filter((a) => a.taskId === task.id);
  const workflowTpl = task.workflowTemplateId
    ? state.workflowTemplates.find((w) => w.id === task.workflowTemplateId)
    : undefined;

  const canApprove = currentUser.permissions.canApproveFinal || task.reviewerId === currentUser.id;
  const isTimerHere = state.activeTimer?.taskId === task.id;
  const isTimerRunning = isTimerHere && state.activeTimer?.running;

  const extractMentionIds = (text: string): string[] => {
    const lower = text.toLowerCase();
    return state.employees
      .filter((emp) => {
        const first = emp.name.split(' ')[0].toLowerCase();
        return first && new RegExp(`@${first}\\b`, 'i').test(lower);
      })
      .map((emp) => emp.id);
  };

  const renderWithMentions = (text: string) => {
    const tokens = text.split(/(@[A-Za-z0-9_.-]+)/g);
    return tokens.map((tok, i) => {
      if (tok.startsWith('@') && tok.length > 1) {
        const handle = tok.slice(1).toLowerCase();
        const matched = state.employees.some(
          (emp) => emp.name.split(' ')[0].toLowerCase() === handle
        );
        if (matched) {
          return (
            <span
              key={i}
              className="rounded bg-[#EAE6FD] px-1 py-0.5 font-semibold text-[#4F3BB8] dark:bg-[#7661E2]/25 dark:text-[#CFC6FD]"
            >
              {tok}
            </span>
          );
        }
      }
      return <React.Fragment key={i}>{tok}</React.Fragment>;
    });
  };

  const handleCommentTextChange = (val: string) => {
    setCommentText(val);
    const match = val.match(/(?:^|\s)@([A-Za-z0-9_.-]*)$/);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const insertMention = (firstName: string) => {
    setCommentText((prev) => {
      const replaced = prev.replace(/(?:^|\s)@([A-Za-z0-9_.-]*)$/, (m) => {
        const prefix = m.startsWith(' ') ? ' ' : '';
        return `${prefix}@${firstName} `;
      });
      if (replaced !== prev) return replaced;
      return `${prev}${prev ? ' ' : ''}@${firstName} `;
    });
    setMentionQuery(null);
  };

  const mentionSuggestions =
    mentionQuery !== null
      ? state.employees.filter((emp) => emp.name.toLowerCase().includes(mentionQuery)).slice(0, 6)
      : [];

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubTitle.trim()) return;
    addSubtask(task.id, newSubTitle, newSubAssignee || task.assignedToId, task.deadline);
    setNewSubTitle('');
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    addComment(task.id, commentText, commentType, extractMentionIds(commentText));
    setCommentText('');
    setMentionQuery(null);
    setCommentType('comment');
  };

  const handleReplySubmit = (parentId: string) => {
    if (!replyText.trim()) return;
    addComment(task.id, replyText, 'comment', extractMentionIds(replyText), parentId);
    setReplyToId(null);
    setReplyText('');
  };

  const handleHandoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (handoverAction === 'return_changes' && !handoverComment.trim()) return;
    handoverTask(task.id, {
      action: handoverAction,
      nextAssigneeId:
        handoverAction === 'assign_next' || handoverAction === 'complete_stage' || handoverAction === 'return_changes'
          ? handoverTarget || undefined
          : undefined,
      reviewerId: handoverAction === 'submit_review' || handoverAction === 'request_approval' ? handoverTarget || task.reviewerId : undefined,
      comment: handoverComment,
      publishedPostLink: handoverAction === 'mark_published' ? publishLink : undefined,
    });
    setHandoverComment('');
    setPublishLink('');
    setHandoverOpen(false);
  };

  const handleAddAttachment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!attLabel.trim() || !attUrl.trim()) return;
    addAttachment(task.id, attLabel, attUrl, attUrl.toLowerCase().endsWith('.pdf') ? 'file' : 'link');
    setAttLabel('');
    setAttUrl('');
    setShowAttForm(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <div className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#ECEEF2] bg-white shadow-2xl dark:border-[#1B1D24] dark:bg-[#111216]">
        {/* Header */}
        <div className="border-b border-[#ECEEF2] px-5 py-4 dark:border-[#1B1D24]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#7B8396]">
                <CompanyMark company={company} size="xs" />
                <span className="font-medium text-[#334155] dark:text-[#CBD5E1]">{company?.name}</span>
                <span>·</span>
                <span className="font-mono font-semibold">{task.code}</span>
                <span>·</span>
                <span>{task.category}</span>
                {task.requiresFinalApproval && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                      <Lock className="h-3 w-3" /> Approval gated
                    </span>
                  </>
                )}
              </div>
              {editingTitle ? (
                <form
                  className="flex items-center gap-2 pt-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftTitle.trim() && draftTitle.trim() !== task.title) {
                      updateTask(task.id, { title: draftTitle.trim() });
                    }
                    setEditingTitle(false);
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    className="flex-1 rounded-lg border border-[#7661E2] bg-white px-2.5 py-1 font-display text-base font-bold text-[#171923] focus:outline-none dark:bg-[#1C202D] dark:text-[#EEF0F4]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#624CD4] p-1.5 text-white hover:bg-[#533FC0] cursor-pointer"
                    title="Save title"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(false)}
                    className="rounded-lg border border-[#E2E4ED] p-1.5 text-[#647087] hover:bg-[#F5F6FA] dark:border-[#2A3042] cursor-pointer"
                    title="Cancel"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <div className="group flex items-start gap-2">
                  <h2 className="font-display text-lg font-bold text-[#171923] dark:text-[#EEF0F4]">{task.title}</h2>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTitle(task.title);
                      setEditingTitle(true);
                    }}
                    className="mt-1 rounded p-1 text-[#8B93A7] opacity-60 transition-opacity hover:bg-[#F3F4F8] hover:text-[#624CD4] group-hover:opacity-100 dark:hover:bg-[#1F2433] cursor-pointer"
                    title="Edit title"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close task details"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Quick action controls */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <select
              value={task.status}
              onChange={(e) => moveTaskStatus(task.id, e.target.value as TaskStatus)}
              className="rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
              style={{ color: STATUS_META[task.status].textColor }}
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s} className="text-[#171923] dark:text-[#EEF0F4]">
                  {STATUS_META[s].label}
                </option>
              ))}
            </select>

            <button
              onClick={() => (isTimerRunning ? pauseTimer() : isTimerHere ? resumeTimer() : startTimer(task.id))}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                isTimerRunning
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'bg-[#F4F2FE] text-[#4F3BB8] hover:bg-[#EAE6FD] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
              }`}
            >
              {isTimerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {isTimerRunning ? 'Pause work' : 'Start work'}
            </button>

            <button
              onClick={() => setHandoverOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#23252E] dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              Handover / Workflow
            </button>

            {(previousAssignees.length > 0 ||
              task.status === 'under_review' ||
              task.status === 'final_approval_pending') &&
              task.status !== 'completed' && (
                <button
                  type="button"
                  onClick={() => {
                    const lastPrev =
                      task.previousAssigneeIds[task.previousAssigneeIds.length - 1] ||
                      task.requestedById ||
                      task.createdById ||
                      '';
                    setHandoverAction('return_changes');
                    setHandoverTarget(lastPrev);
                    setHandoverOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 cursor-pointer"
                  title="Send task back to the previous person with a remark"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Send back
                </button>
              )}

            {workflowTpl && (task.currentStageIndex ?? 0) < workflowTpl.stages.length - 1 && task.status !== 'completed' && (
              <button
                type="button"
                onClick={() =>
                  handoverTask(task.id, {
                    action: 'complete_stage',
                    comment: `Completed "${workflowTpl.stages[task.currentStageIndex ?? 0]?.name || 'stage'}" and auto-routed to next owner.`,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                title={`Advance to ${workflowTpl.stages[(task.currentStageIndex ?? 0) + 1]?.name}`}
              >
                <ArrowRight className="h-3.5 w-3.5" />
                Advance &amp; auto-route
              </button>
            )}

            <button
              onClick={() => toggleTaskBlocker(task.id, !task.isBlocked, task.isBlocked ? undefined : 'Flagged as blocked')}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer ${
                task.isBlocked
                  ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                  : 'border-[#E2E4ED] text-[#647087] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#9AA3B5]'
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {task.isBlocked ? 'Blocked' : 'Flag issue'}
            </button>

            <button
              type="button"
              onClick={() => setCalSyncOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] px-2.5 py-1.5 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] cursor-pointer"
              title="Add or update this task on your Google Calendar"
            >
              <Calendar className="h-3.5 w-3.5 text-[#624CD4] dark:text-[#A99BF8]" />
              Google Calendar
            </button>

            <button
              type="button"
              onClick={() => {
                const copy = duplicateTask(task.id);
                if (copy) onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] px-2.5 py-1.5 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] cursor-pointer"
              title="Duplicate task as new pending task"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>

            <button
              type="button"
              onClick={() => {
                setTplName(task.title.slice(0, 48));
                setSaveTplOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] px-2.5 py-1.5 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] cursor-pointer"
              title="Save as reusable task template"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save template
            </button>

            {task.archived ? (
              <button
                type="button"
                onClick={() => restoreTask(task.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
              >
                <ArchiveRestore className="h-3.5 w-3.5" />
                Restore
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  archiveTask(task.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] px-2.5 py-1.5 text-xs font-medium text-[#647087] hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800 dark:border-[#2A3042] dark:text-[#9AA3B5] cursor-pointer"
                title="Archive task (never permanently deleted)"
              >
                <Archive className="h-3.5 w-3.5" />
                Archive
              </button>
            )}
          </div>

          {task.archived && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200">
              <span>This task is archived and hidden from active boards.</span>
              <button
                type="button"
                onClick={() => restoreTask(task.id)}
                className="font-semibold underline cursor-pointer"
              >
                Restore now
              </button>
            </div>
          )}

          {saveTplOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!tplName.trim()) return;
                saveTaskAsTemplate(task.id, tplName);
                setSaveTplOpen(false);
              }}
              className="mt-3 flex items-center gap-2 rounded-xl border border-[#D3CCF8] bg-[#F8F6FF] p-2.5 dark:border-[#7661E2]/40 dark:bg-[#7661E2]/12"
            >
              <input
                type="text"
                autoFocus
                required
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="Template name (e.g. Quarterly Audit Pack)"
                className="flex-1 rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
              />
              <button
                type="submit"
                className="rounded-lg bg-[#624CD4] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setSaveTplOpen(false)}
                className="rounded-lg px-2 py-1.5 text-xs text-[#647087] hover:bg-white cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Expandable Handover Workflow Panel */}
          {handoverOpen && (
            <form
              onSubmit={handleHandoverSubmit}
              className="mt-3 rounded-xl border border-[#D3CCF8] bg-[#F8F6FF] p-3.5 space-y-3 dark:border-[#7661E2]/40 dark:bg-[#7661E2]/12"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <select
                  value={handoverAction}
                  onChange={(e) => {
                    const next = e.target.value as typeof handoverAction;
                    setHandoverAction(next);
                    if (next === 'return_changes') {
                      const lastPrev =
                        task.previousAssigneeIds[task.previousAssigneeIds.length - 1] ||
                        task.requestedById ||
                        task.createdById ||
                        '';
                      setHandoverTarget(lastPrev);
                    }
                  }}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs font-medium dark:border-[#2A3042] dark:bg-[#1C202D]"
                >
                  <option value="submit_review">Submit for review</option>
                  <option value="request_approval">Request final approval</option>
                  <option value="assign_next">Assign to next employee</option>
                  <option value="return_changes">Send back to previous owner</option>
                  <option value="complete_stage">Mark stage as completed</option>
                  {task.category === 'Social Media' && <option value="mark_published">Mark post as published</option>}
                </select>

                {(handoverAction === 'assign_next' ||
                  handoverAction === 'submit_review' ||
                  handoverAction === 'request_approval' ||
                  handoverAction === 'return_changes' ||
                  handoverAction === 'complete_stage') && (
                  <select
                    value={handoverTarget}
                    onChange={(e) => setHandoverTarget(e.target.value)}
                    className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">
                      {handoverAction === 'return_changes'
                        ? 'Most recent previous owner'
                        : handoverAction === 'assign_next'
                          ? 'Select next employee...'
                          : 'Use current reviewer'}
                    </option>
                    {handoverAction === 'return_changes' && previousAssignees.length > 0 && (
                      <optgroup label="Previous owners">
                        {[...previousAssignees].reverse().map((e) =>
                          e ? (
                            <option key={`prev-${e.id}`} value={e.id}>
                              {e.name} ({e.role})
                            </option>
                          ) : null
                        )}
                      </optgroup>
                    )}
                    <optgroup label={handoverAction === 'return_changes' ? 'All team members' : 'Team members'}>
                      {state.employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name} ({e.role})
                        </option>
                      ))}
                    </optgroup>
                  </select>
                )}
              </div>

              {handoverAction === 'mark_published' && (
                <input
                  type="url"
                  value={publishLink}
                  onChange={(e) => setPublishLink(e.target.value)}
                  placeholder="Published post URL (optional)"
                  className="w-full rounded-lg border border-[#E2E4ED] bg-white px-3 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                />
              )}

              {handoverAction === 'return_changes' ? (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    required
                    value={handoverComment}
                    onChange={(e) => setHandoverComment(e.target.value)}
                    placeholder="Write a clear remark explaining what needs to be changed or fixed..."
                    className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs focus:border-amber-500 focus:outline-none dark:border-amber-500/40 dark:bg-[#1C202D]"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                      This remark is saved in comments and sent as a notification.
                    </span>
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Send back with remark
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={handoverComment}
                    onChange={(e) => setHandoverComment(e.target.value)}
                    placeholder="Add handover note for the next owner / reviewer..."
                    className="flex-1 rounded-lg border border-[#E2E4ED] bg-white px-3 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#624CD4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                  >
                    Confirm
                  </button>
                </div>
              )}
            </form>
          )}
        </div>

        {/* Always-visible Accountability Chain */}
        <div className="grid grid-cols-2 gap-3 border-b border-[#ECEEF2] bg-[#FAFAFB] px-5 py-3 text-[11px] sm:grid-cols-3 dark:border-[#1B1D24] dark:bg-[#0E0F13]">
          <div>
            <p className="text-[#7B8396]">Requested by</p>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-[#171923] dark:text-[#EEF0F4]">
              <Avatar employee={requester} size="xs" />
              <span className="truncate">{requester?.name || '—'}</span>
            </div>
          </div>
          <div>
            <p className="text-[#7B8396]">Currently responsible</p>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-[#171923] dark:text-[#EEF0F4]">
              <Avatar employee={assignee} size="xs" />
              <span className="truncate">{assignee?.name || '—'}</span>
            </div>
          </div>
          <div>
            <p className="text-[#7B8396]">Needs approval from</p>
            <div className="mt-1 flex items-center gap-1.5 font-medium text-[#171923] dark:text-[#EEF0F4]">
              {reviewer ? (
                <>
                  <Avatar employee={reviewer} size="xs" />
                  <span className="truncate">{reviewer.name}</span>
                </>
              ) : (
                <span className="text-[#8B93A7]">None</span>
              )}
            </div>
          </div>
          <div>
            <p className="text-[#7B8396]">Previously worked on</p>
            <p className="mt-1 truncate font-medium text-[#334155] dark:text-[#CBD5E1]">
              {previousAssignees.length > 0 ? previousAssignees.map((e) => e?.name.split(' ')[0]).join(', ') : 'First assignee'}
            </p>
          </div>
          <div>
            <p className="text-[#7B8396]">Next in line</p>
            <p className="mt-1 truncate font-medium text-[#334155] dark:text-[#CBD5E1]">
              {nextEmp?.name || '—'}
            </p>
          </div>
          <div>
            <p className="text-[#7B8396]">Time in current stage</p>
            <p className="mt-1 inline-flex items-center gap-1 font-semibold text-[#624CD4] tabular-nums dark:text-[#B7A9FA]">
              <Clock className="h-3 w-3" /> {formatDurationInStage(task.stageEnteredAt)}
            </p>
          </div>
        </div>

        {/* Inline Tabs */}
        <div className="flex items-center gap-5 border-b border-[#F0F1F6] px-5 dark:border-[#212533]">
          {[
            { id: 'details', label: 'Details & Subtasks' },
            { id: 'comments', label: `Comments (${task.comments.length})` },
            { id: 'approvals', label: `Approvals (${task.approvalHistory.length})` },
            { id: 'activity', label: `History (${taskActivities.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`relative py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id
                  ? 'text-[#4F3BB8] dark:text-[#CFC6FD]'
                  : 'text-[#7B8396] hover:text-[#171923] dark:hover:text-[#EEF0F4]'
              }`}
            >
              {t.label}
              {tab === t.id && <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[#624CD4]" />}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="custom-scrollbar flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'details' && (
            <>
              {/* Workflow progress steps */}
              {workflowTpl && (
                <div className="rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] p-3.5 dark:border-[#232836] dark:bg-[#181B25]">
                  <p className="mb-2 text-[11px] font-semibold text-[#647087] dark:text-[#9AA3B5]">
                    Pipeline: {workflowTpl.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {workflowTpl.stages.map((st, idx) => {
                      const currentIdx = task.currentStageIndex ?? 0;
                      const done = idx < currentIdx || task.status === 'completed';
                      const active = idx === currentIdx && task.status !== 'completed';
                      return (
                        <React.Fragment key={st.id}>
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              active
                                ? 'bg-[#624CD4] text-white'
                                : done
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-[#ECEEF4] text-[#647087] dark:bg-[#232836] dark:text-[#8E96AA]'
                            }`}
                          >
                            {st.name}
                          </span>
                          {idx < workflowTpl.stages.length - 1 && <span className="text-[10px] text-[#9AA2B5]">→</span>}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Quick Meta Editors (Full inline editing) */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Priority</span>
                  <select
                    value={task.priority}
                    onChange={(e) => updateTask(task.id, { priority: e.target.value as TaskPriority })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className={`text-[11px] ${overdue ? 'text-red-600 font-semibold' : 'text-[#7B8396]'}`}>
                    Deadline {overdue ? '(Overdue)' : ''}
                  </span>
                  <input
                    type="date"
                    value={task.deadline}
                    onChange={(e) => updateTask(task.id, { deadline: e.target.value }, 'Adjusted inside task drawer')}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2 py-1.5 text-xs tabular-nums dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Assigned to</span>
                  <select
                    value={task.assignedToId}
                    onChange={(e) => updateTask(task.id, { assignedToId: e.target.value })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Tracked / Est.</span>
                  {editingHours ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min="0.5"
                        step="0.5"
                        autoFocus
                        value={draftHours}
                        onChange={(e) => setDraftHours(e.target.value)}
                        className="w-full rounded-lg border border-[#7661E2] bg-white px-2 py-1 text-xs tabular-nums dark:bg-[#1C202D]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const parsed = Number(draftHours);
                          if (parsed > 0) updateTask(task.id, { estimatedHours: parsed });
                          setEditingHours(false);
                        }}
                        className="rounded bg-[#624CD4] p-1 text-white cursor-pointer"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftHours(String(task.estimatedHours));
                        setEditingHours(true);
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] px-2.5 py-1.5 text-xs font-semibold tabular-nums hover:border-[#7661E2]/40 dark:border-[#262B3A] dark:bg-[#1C202D] cursor-pointer"
                      title="Click to edit estimated hours"
                    >
                      <span>{task.actualHours}h / {task.estimatedHours}h</span>
                      <Pencil className="h-3 w-3 text-[#8B93A7]" />
                    </button>
                  )}
                </div>

                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Category</span>
                  <select
                    value={task.category}
                    onChange={(e) => updateTask(task.id, { category: e.target.value })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    {state.categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Department</span>
                  <select
                    value={task.department}
                    onChange={(e) => updateTask(task.id, { department: e.target.value as Department })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Reviewer / Approver</span>
                  <select
                    value={task.reviewerId || ''}
                    onChange={(e) => updateTask(task.id, { reviewerId: e.target.value || undefined })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">None</option>
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.name}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[#7B8396]">Workflow Pipeline</span>
                  <select
                    value={task.workflowTemplateId || ''}
                    onChange={(e) => updateTask(task.id, { workflowTemplateId: e.target.value || undefined, currentStageIndex: 0 })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">None</option>
                    {state.workflowTemplates.map((wf) => (
                      <option key={wf.id} value={wf.id}>{wf.name}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 col-span-2">
                  <span className="text-[11px] text-[#7B8396]">Next in line (auto-handover target)</span>
                  <select
                    value={task.nextAssigneeId || ''}
                    onChange={(e) => updateTask(task.id, { nextAssigneeId: e.target.value || undefined })}
                    className="w-full rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">Auto-match by workflow role</option>
                    {state.employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>{emp.name} ({emp.role})</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Briefing (inline editable) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#171923] dark:text-[#EEF0F4]">Briefing</h3>
                  {!editingBriefing && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftBriefing(task.briefing || '');
                        setEditingBriefing(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#624CD4] hover:underline cursor-pointer dark:text-[#B7A9FA]"
                    >
                      <Pencil className="h-3 w-3" /> Edit briefing
                    </button>
                  )}
                </div>
                {editingBriefing ? (
                  <div className="space-y-2 rounded-xl border border-[#7661E2]/50 bg-[#FAFBFD] p-3 dark:bg-[#181B25]">
                    <textarea
                      rows={4}
                      autoFocus
                      value={draftBriefing}
                      onChange={(e) => setDraftBriefing(e.target.value)}
                      placeholder="Write task context, deliverables, and acceptance criteria..."
                      className="w-full rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs leading-relaxed text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#141720] dark:text-[#EEF0F4]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingBriefing(false)}
                        className="rounded-lg border border-[#E2E4ED] px-3 py-1.5 text-xs font-medium text-[#647087] hover:bg-[#F5F6FA] dark:border-[#2A3042] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (draftBriefing.trim() !== task.briefing) {
                            updateTask(task.id, { briefing: draftBriefing.trim() });
                          }
                          setEditingBriefing(false);
                        }}
                        className="rounded-lg bg-[#624CD4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                      >
                        Save briefing
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] p-3.5 text-xs leading-relaxed text-[#334155] whitespace-pre-wrap dark:border-[#1B1D24] dark:bg-[#0E0F13] dark:text-[#CBD5E1]">
                    {task.briefing || 'No detailed briefing added yet.'}
                  </p>
                )}
              </div>

              {/* Dependencies (Prerequisites) with cycle prevention */}
              {(() => {
                const depIds = task.dependsOnTaskIds || [];
                const depTasks = depIds
                  .map((id) => state.tasks.find((t) => t.id === id))
                  .filter((t): t is NonNullable<typeof t> => Boolean(t));
                const openBlockers = depTasks.filter((t) => t.status !== 'completed');

                const wouldCreateCycle = (candidateId: string): boolean => {
                  const visited = new Set<string>();
                  const stack = [candidateId];
                  while (stack.length > 0) {
                    const curr = stack.pop()!;
                    if (curr === task.id) return true;
                    if (visited.has(curr)) continue;
                    visited.add(curr);
                    const found = state.tasks.find((t) => t.id === curr);
                    (found?.dependsOnTaskIds || []).forEach((next) => stack.push(next));
                  }
                  return false;
                };

                const available = state.tasks
                  .filter(
                    (t) =>
                      !t.archived &&
                      t.id !== task.id &&
                      !depIds.includes(t.id) &&
                      !wouldCreateCycle(t.id)
                  )
                  .sort((a, b) => a.code.localeCompare(b.code));

                return (
                  <div className="space-y-2 border-t border-[#ECEEF2] pt-4 dark:border-[#1B1D24]">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                        <Link2 className="h-3.5 w-3.5 text-[#8A909E]" />
                        Prerequisites ({depTasks.length})
                      </h3>
                      {openBlockers.length > 0 && (
                        <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          Waiting on {openBlockers.length} open task{openBlockers.length === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>

                    {depTasks.length > 0 && (
                      <div className="divide-y divide-[#ECEEF2] rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] dark:divide-[#1B1D24] dark:border-[#1B1D24] dark:bg-[#0E0F13]">
                        {depTasks.map((dep) => {
                          const done = dep.status === 'completed';
                          return (
                            <div key={dep.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: done ? '#22C55E' : '#D97706' }}
                                />
                                <span className="font-mono text-[11px] text-[#8A909E]">{dep.code}</span>
                                <span className={`truncate ${done ? 'text-[#8A909E] line-through' : 'text-[#14151A] dark:text-[#EDEEF2]'}`}>
                                  {dep.title}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateTask(
                                    task.id,
                                    { dependsOnTaskIds: depIds.filter((id) => id !== dep.id) },
                                    `Removed prerequisite ${dep.code}`
                                  )
                                }
                                className="rounded p-1 text-[#8A909E] hover:text-red-500 cursor-pointer"
                                title="Remove prerequisite"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {available.length > 0 && depIds.length < 20 && (
                      <select
                        value=""
                        onChange={(e) => {
                          if (!e.target.value) return;
                          const picked = state.tasks.find((t) => t.id === e.target.value);
                          updateTask(
                            task.id,
                            { dependsOnTaskIds: [...depIds, e.target.value] },
                            picked ? `Linked prerequisite ${picked.code}` : 'Added prerequisite'
                          );
                        }}
                        className="w-full rounded-lg border border-[#ECEEF2] bg-white px-2.5 py-1.5 text-xs text-[#6B7280] focus:border-[#624CD4] focus:outline-none dark:border-[#1B1D24] dark:bg-[#111216] dark:text-[#9CA3B2]"
                      >
                        <option value="">+ Add prerequisite task...</option>
                        {available.map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            [{cand.code}] {cand.title}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                );
              })()}

              {/* Social Media Metadata */}
              {task.socialMedia && (
                <div className="rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] p-4 space-y-2 dark:border-[#242938] dark:bg-[#181B25]">
                  <h3 className="text-xs font-bold text-[#171923] dark:text-[#EEF0F4]">Social Media / Video Details</h3>
                  <div className="flex flex-wrap gap-4 text-xs text-[#4B5565] dark:text-[#CBD5E1]">
                    {task.socialMedia.platform && <span>Platform: <strong>{task.socialMedia.platform}</strong></span>}
                    {task.socialMedia.contentFormat && <span>Format: <strong>{task.socialMedia.contentFormat}</strong></span>}
                    {task.socialMedia.scheduledPublishDate && (
                      <span>Scheduled: <strong>{formatShortDate(task.socialMedia.scheduledPublishDate)}</strong></span>
                    )}
                  </div>
                  {task.socialMedia.caption && (
                    <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                      <strong>Caption:</strong> {task.socialMedia.caption}
                    </p>
                  )}
                  {task.socialMedia.script && (
                    <p className="text-xs text-[#334155] dark:text-[#CBD5E1]">
                      <strong>Script:</strong> {task.socialMedia.script}
                    </p>
                  )}
                  {task.socialMedia.publishedPostLink && (
                    <a
                      href={task.socialMedia.publishedPostLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#624CD4] hover:underline"
                    >
                      View published post <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              {/* Subtasks & Checklist (expandable/collapsible) */}
              <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 space-y-3 dark:border-[#242938] dark:bg-[#181B25]">
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => setSubtasksExpanded((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-bold text-[#171923] dark:text-[#EEF0F4] cursor-pointer"
                  >
                    {subtasksExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    <span>Subtasks ({subProgress.completed}/{subProgress.total})</span>
                  </button>
                  <span className="text-xs font-semibold text-[#624CD4] tabular-nums dark:text-[#B7A9FA]">
                    {subProgress.percent}%
                  </span>
                </div>

                {subProgress.total > 0 && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#252A38]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${subProgress.percent}%`,
                        backgroundColor: subProgress.percent === 100 ? '#22C55E' : company?.color || '#7661E2',
                      }}
                    />
                  </div>
                )}

                {subtasksExpanded && (
                  <div className="space-y-2.5 pt-1">
                    {task.subtasks.map((sub) => {
                      const subOwner = getEmployee(sub.assigneeId);
                      const isEditingSub = editingSubId === sub.id;
                      return (
                        <div
                          key={sub.id}
                          className="rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] p-2.5 space-y-2 dark:border-[#262B3A] dark:bg-[#1C202D]"
                        >
                          {isEditingSub ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                autoFocus
                                value={draftSubTitle}
                                onChange={(e) => setDraftSubTitle(e.target.value)}
                                className="w-full rounded-md border border-[#7661E2] bg-white px-2.5 py-1.5 text-xs focus:outline-none dark:bg-[#141720]"
                              />
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={draftSubAssignee}
                                  onChange={(e) => setDraftSubAssignee(e.target.value)}
                                  className="rounded-md border border-[#E2E4ED] bg-white px-2 py-1 text-[11px] dark:border-[#2C3346] dark:bg-[#141720]"
                                >
                                  {state.employees.map((emp) => (
                                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                                  ))}
                                </select>
                                <input
                                  type="date"
                                  value={draftSubDeadline}
                                  onChange={(e) => setDraftSubDeadline(e.target.value)}
                                  className="rounded-md border border-[#E2E4ED] bg-white px-2 py-1 text-[11px] tabular-nums dark:border-[#2C3346] dark:bg-[#141720]"
                                />
                                <div className="ml-auto flex gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setEditingSubId(null)}
                                    className="rounded-md border border-[#E2E4ED] px-2 py-1 text-[11px] text-[#647087] dark:border-[#2C3346] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (draftSubTitle.trim()) {
                                        updateSubtask(task.id, sub.id, {
                                          title: draftSubTitle.trim(),
                                          assigneeId: draftSubAssignee,
                                          deadline: draftSubDeadline,
                                        });
                                      }
                                      setEditingSubId(null);
                                    }}
                                    className="rounded-md bg-[#624CD4] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                  >
                                    Save
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <label className="flex items-start gap-2 cursor-pointer flex-1 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={sub.status === 'completed'}
                                  onChange={(e) => updateSubtaskStatus(task.id, sub.id, e.target.checked ? 'completed' : 'in_progress')}
                                  className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
                                />
                                <div className="min-w-0">
                                  <p className={`text-xs font-medium ${sub.status === 'completed' ? 'line-through text-[#8B93A7]' : 'text-[#171923] dark:text-[#EEF0F4]'}`}>
                                    {sub.title}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[#7B8396]">
                                    <span className="inline-flex items-center gap-1">
                                      <Avatar employee={subOwner} size="xs" />
                                      {subOwner?.name}
                                    </span>
                                    <span>·</span>
                                    <span className="tabular-nums">Due {formatShortDate(sub.deadline)}</span>
                                  </div>
                                </div>
                              </label>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <StatusLabel status={sub.status} compact />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSubId(sub.id);
                                    setDraftSubTitle(sub.title);
                                    setDraftSubAssignee(sub.assigneeId);
                                    setDraftSubDeadline(sub.deadline);
                                  }}
                                  className="rounded p-1 text-[#8B93A7] hover:bg-white hover:text-[#624CD4] dark:hover:bg-[#141720] cursor-pointer"
                                  title="Edit subtask"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteSubtask(task.id, sub.id)}
                                  className="rounded p-1 text-[#8B93A7] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 cursor-pointer"
                                  title="Delete subtask"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}

                          {sub.comments.length > 0 && (
                            <div className="pl-6 space-y-1">
                              {sub.comments.map((sc) => (
                                <p key={sc.id} className="text-[11px] text-[#4B5565] dark:text-[#CBD5E1]">
                                  <strong>{getEmployee(sc.authorId)?.name.split(' ')[0]}:</strong> {sc.content}
                                </p>
                              ))}
                            </div>
                          )}

                          <div className="flex gap-1.5 pl-6">
                            <input
                              type="text"
                              value={subCommentText[sub.id] || ''}
                              onChange={(e) => setSubCommentText((prev) => ({ ...prev, [sub.id]: e.target.value }))}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && subCommentText[sub.id]?.trim()) {
                                  addSubtaskComment(task.id, sub.id, subCommentText[sub.id]);
                                  setSubCommentText((prev) => ({ ...prev, [sub.id]: '' }));
                                }
                              }}
                              placeholder="Add subtask note..."
                              className="flex-1 rounded-md border border-[#E6E7EF] bg-white px-2 py-1 text-[11px] focus:outline-none dark:border-[#2C3346] dark:bg-[#141720]"
                            />
                          </div>
                        </div>
                      );
                    })}

                    <form onSubmit={handleAddSubtask} className="flex flex-wrap gap-2 pt-1">
                      <input
                        type="text"
                        value={newSubTitle}
                        onChange={(e) => setNewSubTitle(e.target.value)}
                        placeholder="Add new subtask..."
                        className="flex-1 min-w-[160px] rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-1.5 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
                      />
                      <select
                        value={newSubAssignee}
                        onChange={(e) => setNewSubAssignee(e.target.value)}
                        className="rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-2 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                      >
                        <option value="">Assignee</option>
                        {state.employees.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name.split(' ')[0]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#624CD4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add
                      </button>
                    </form>
                  </div>
                )}
              </div>

              {/* Attachments & Reference Links */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-[#171923] dark:text-[#EEF0F4]">
                    Attachments &amp; links ({task.attachments.length})
                  </h3>
                  <button
                    onClick={() => setShowAttForm((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#624CD4] hover:underline cursor-pointer"
                  >
                    <Paperclip className="h-3.5 w-3.5" /> Add link/file
                  </button>
                </div>

                {showAttForm && (
                  <form onSubmit={handleAddAttachment} className="flex flex-wrap gap-2 rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] p-2.5 dark:border-[#262B3A] dark:bg-[#181B25]">
                    <input
                      type="text"
                      required
                      value={attLabel}
                      onChange={(e) => setAttLabel(e.target.value)}
                      placeholder="Label (e.g. Policy Draft v3.pdf)"
                      className="flex-1 min-w-[140px] rounded-md border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    />
                    <input
                      type="url"
                      required
                      value={attUrl}
                      onChange={(e) => setAttUrl(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 min-w-[140px] rounded-md border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    />
                    <button
                      type="submit"
                      className="rounded-md bg-[#624CD4] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                )}

                {task.attachments.length > 0 && (
                  <div className="space-y-1.5">
                    {task.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] px-3 py-2 text-xs hover:border-[#7661E2]/40 dark:border-[#242938] dark:bg-[#181B25]"
                      >
                        <span className="flex items-center gap-2 truncate font-medium text-[#171923] dark:text-[#EEF0F4]">
                          <Link2 className="h-3.5 w-3.5 text-[#624CD4]" />
                          {att.label}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-[#8B93A7]" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'comments' && (
            <div className="space-y-4">
              {/* New comment box */}
              <form onSubmit={handleAddComment} className="relative rounded-xl border border-[#E6E7EF] bg-[#FAFBFD] p-3.5 space-y-2.5 dark:border-[#252A38] dark:bg-[#181B25]">
                <div className="flex flex-wrap items-center gap-2">
                  {(['comment', 'issue', 'clarification'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCommentType(t)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize cursor-pointer ${
                        commentType === t
                          ? t === 'issue'
                            ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                            : 'bg-[#EAE6FD] text-[#4F3BB8] dark:bg-[#7661E2]/25 dark:text-[#CFC6FD]'
                          : 'text-[#647087]'
                      }`}
                    >
                      {t === 'issue' ? 'Report issue / blocker' : t}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <textarea
                    rows={2}
                    value={commentText}
                    onChange={(e) => handleCommentTextChange(e.target.value)}
                    placeholder="Write a comment, type @ to mention a teammate, or report a blocker..."
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                  {mentionQuery !== null && mentionSuggestions.length > 0 && (
                    <div className="absolute left-0 bottom-full z-20 mb-1.5 w-64 rounded-xl border border-[#E2E4ED] bg-white p-1.5 shadow-lg dark:border-[#2C3346] dark:bg-[#1B1F2C]">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-[#8B93A7]">
                        Mention teammate
                      </p>
                      {mentionSuggestions.map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => insertMention(emp.name.split(' ')[0])}
                          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[#F4F2FE] dark:hover:bg-[#7661E2]/20 cursor-pointer"
                        >
                          <Avatar employee={emp} size="xs" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-[#171923] dark:text-[#EEF0F4]">{emp.name}</p>
                            <p className="truncate text-[10px] text-[#7B8396]">{emp.role}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {state.employees.slice(0, 5).map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => insertMention(e.name.split(' ')[0])}
                        className="rounded bg-[#ECEEF4] px-1.5 py-0.5 text-[10px] font-medium text-[#4B5565] hover:bg-[#E1E4EE] dark:bg-[#232836] dark:text-[#CBD5E1] cursor-pointer"
                      >
                        @{e.name.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[#624CD4] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                  >
                    <Send className="h-3 w-3" /> Post
                  </button>
                </div>
              </form>

              {(() => {
                const pinnedComments = task.comments.filter((c) => c.pinned);
                const sortedComments = [...task.comments].sort((a, b) => {
                  if (a.pinned && !b.pinned) return -1;
                  if (!a.pinned && b.pinned) return 1;
                  return a.createdAt.localeCompare(b.createdAt);
                });

                if (task.comments.length === 0) {
                  return (
                    <div className="py-10 text-center text-xs text-[#7B8396]">
                      <MessageSquare className="mx-auto mb-2 h-6 w-6 opacity-40" />
                      No comments yet. Start the discussion above.
                    </div>
                  );
                }

                return (
                  <div className="space-y-3.5">
                    {pinnedComments.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-2 dark:border-amber-500/30 dark:bg-amber-500/10">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-900 dark:text-amber-300">
                          <Pin className="h-3.5 w-3.5" />
                          <span>Pinned notes ({pinnedComments.length})</span>
                        </div>
                        {pinnedComments.map((pm) => (
                          <div key={`pin-${pm.id}`} className="flex items-start justify-between gap-2 text-xs text-amber-950 dark:text-amber-100">
                            <p className="leading-relaxed">
                              <strong>{getEmployee(pm.authorId)?.name.split(' ')[0]}:</strong>{' '}
                              {renderWithMentions(pm.content)}
                            </p>
                            <button
                              type="button"
                              onClick={() => togglePinComment(task.id, pm.id)}
                              className="shrink-0 text-[10px] font-semibold text-amber-800 hover:underline dark:text-amber-300 cursor-pointer"
                            >
                              Unpin
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {sortedComments.map((cm) => {
                      const author = getEmployee(cm.authorId);
                      const readByIds = Array.isArray(cm.readBy) ? cm.readBy : [cm.authorId];
                      const readers = readByIds
                        .map((id) => getEmployee(id))
                        .filter((emp): emp is NonNullable<typeof emp> => Boolean(emp));
                      const readerNames = readers.map((r) => r.name).join(', ');
                      return (
                        <div
                          key={cm.id}
                          className={`rounded-xl border p-3.5 dark:bg-[#181B25] ${
                            cm.pinned
                              ? 'border-amber-300 bg-amber-50/25 dark:border-amber-500/40'
                              : 'border-[#ECEEF4] bg-white dark:border-[#242938]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Avatar employee={author} size="sm" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                  {author?.name}
                                  {cm.type !== 'comment' && (
                                    <span className="text-[10px] font-semibold uppercase text-[#624CD4] dark:text-[#B7A9FA]">
                                      {cm.type}
                                    </span>
                                  )}
                                  {cm.pinned && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                      <Pin className="h-2.5 w-2.5" /> Pinned
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => togglePinComment(task.id, cm.id)}
                                    className="rounded p-1 text-[#8B93A7] hover:bg-[#F3F4F8] hover:text-amber-700 dark:hover:bg-[#232836] cursor-pointer"
                                    title={cm.pinned ? 'Unpin comment' : 'Pin comment to top'}
                                  >
                                    {cm.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                                  </button>
                                  <span className="text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(cm.createdAt, tz)}</span>
                                </div>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-[#334155] dark:text-[#CBD5E1]">
                                {renderWithMentions(cm.content)}
                              </p>

                              {cm.replies.length > 0 && (
                                <div className="mt-2.5 space-y-2 border-l border-[#E2E4ED] pl-3 dark:border-[#2C3346]">
                                  {cm.replies.map((rep) => (
                                    <div key={rep.id} className="text-xs">
                                      <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                        {getEmployee(rep.authorId)?.name}:
                                      </span>{' '}
                                      <span className="text-[#4B5565] dark:text-[#CBD5E1]">
                                        {renderWithMentions(rep.content)}
                                      </span>
                                      <span className="ml-2 text-[10px] text-[#8B93A7]">{formatDateTime(rep.createdAt, tz)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                                {replyToId === cm.id ? (
                                  <div className="flex flex-1 gap-1.5">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={replyText}
                                      onChange={(e) => setReplyText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleReplySubmit(cm.id);
                                      }}
                                      placeholder="Write a reply (supports @mentions)..."
                                      className="flex-1 rounded-md border border-[#E2E4ED] bg-[#FAFBFD] px-2.5 py-1 text-xs focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleReplySubmit(cm.id)}
                                      className="rounded-md bg-[#624CD4] px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                    >
                                      Reply
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setReplyToId(cm.id)}
                                    className="text-[11px] font-medium text-[#647087] hover:text-[#624CD4] cursor-pointer"
                                  >
                                    Reply
                                  </button>
                                )}

                                {/* Read receipt indicator */}
                                <div
                                  className="inline-flex items-center gap-1.5 text-[10px] text-[#7B8396]"
                                  title={`Seen by: ${readerNames || 'Author'}`}
                                >
                                  <CheckCheck className={`h-3.5 w-3.5 ${readers.length > 1 ? 'text-[#624CD4] dark:text-[#B7A9FA]' : 'text-[#9AA2B5]'}`} />
                                  <span className="tabular-nums">
                                    Seen by {readers.length}
                                  </span>
                                  <div className="flex -space-x-1.5">
                                    {readers.slice(0, 3).map((r) => (
                                      <Avatar key={r.id} employee={r} size="xs" />
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {tab === 'approvals' && (
            <div className="space-y-4">
              {canApprove && (task.status === 'under_review' || task.status === 'final_approval_pending') && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3 dark:border-amber-500/30 dark:bg-amber-500/10">
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-300">Your approval decision</p>
                  <input
                    type="text"
                    value={approvalFeedback}
                    onChange={(e) => setApprovalFeedback(e.target.value)}
                    placeholder="Add approval comment or requested changes..."
                    className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs focus:outline-none dark:border-amber-500/30 dark:bg-[#1C202D]"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        reviewTask(task.id, 'changes_requested', approvalFeedback);
                        setApprovalFeedback('');
                      }}
                      className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 cursor-pointer"
                    >
                      Request changes
                    </button>
                    <button
                      onClick={() => {
                        reviewTask(task.id, 'approved', approvalFeedback);
                        setApprovalFeedback('');
                      }}
                      className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Approve
                    </button>
                  </div>
                </div>
              )}

              {task.approvalHistory.length === 0 ? (
                <p className="py-10 text-center text-xs text-[#7B8396]">No approvals recorded yet for this task.</p>
              ) : (
                <div className="space-y-2.5">
                  {task.approvalHistory.map((rec) => {
                    const appEmp = getEmployee(rec.approverId);
                    return (
                      <div key={rec.id} className="rounded-xl border border-[#ECEEF4] bg-white p-3.5 dark:border-[#242938] dark:bg-[#181B25]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {rec.decision === 'approved' ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <RotateCcw className="h-4 w-4 text-red-500" />
                            )}
                            <span className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                              {appEmp?.name} · {rec.decision === 'approved' ? 'Approved' : 'Requested changes'}
                            </span>
                          </div>
                          <span className="text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(rec.timestamp, tz)}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#7B8396]">Stage: {rec.stage}</p>
                        {rec.comment && (
                          <p className="mt-1 text-xs text-[#334155] dark:text-[#CBD5E1]">&ldquo;{rec.comment}&rdquo;</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'activity' && (
            <div className="space-y-3.5">
              {taskActivities.map((act) => {
                const actor = getEmployee(act.actorId);
                return (
                  <div key={act.id} className="flex items-start gap-3 border-b border-[#F2F3F7] pb-3 last:border-b-0 dark:border-[#202432]">
                    <Avatar employee={actor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">
                          {actor?.name} · <span className="text-[#624CD4] dark:text-[#B7A9FA]">{ACTION_LABELS[act.action]}</span>
                        </span>
                        <span className="text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(act.timestamp, tz)}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-[#4B5565] dark:text-[#CBD5E1]">{act.summary}</p>
                      {act.previousValue && act.newValue && (
                        <p className="mt-0.5 text-[11px] text-[#7B8396]">
                          {act.previousValue} → <strong className="text-[#171923] dark:text-[#EEF0F4]">{act.newValue}</strong>
                        </p>
                      )}
                      {act.comment && (
                        <p className="mt-1 text-[11px] italic text-[#647087] dark:text-[#9AA3B5]">&ldquo;{act.comment}&rdquo;</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <CalendarSyncModal
        open={calSyncOpen}
        onClose={() => setCalSyncOpen(false)}
        tasks={[task]}
        heading={`Sync ${task.code} to Google Calendar`}
        showAutoSyncControls={false}
      />
    </div>
  );
}

import React, { useState } from 'react';
import { AlertCircle, Archive, ArrowUpDown, Lock, MessageSquare, X } from 'lucide-react';
import { Task, TaskPriority, TaskStatus } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  formatShortDate,
  getTaskSubtaskProgress,
  isTaskOverdue,
  STATUS_META,
  STATUS_ORDER,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, EmptyState, PrioritySignal } from '@/src/components/ui/Primitives';

interface TaskTableProps {
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onCreateTask: () => void;
}

export function TaskTable({ tasks, onSelectTask, onCreateTask }: TaskTableProps) {
  const { state, getCompany, getEmployee, moveTaskStatus, bulkUpdateTasks, updateSettings } = useStore();
  const [sortBy, setSortBy] = useState<'deadline' | 'priority' | 'updated'>('deadline');
  const [sortAsc, setSortAsc] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<TaskStatus | ''>('');
  const [bulkPriority, setBulkPriority] = useState<TaskPriority | ''>('');
  const [bulkAssignee, setBulkAssignee] = useState<string>('');

  const showComment = state.settings.showLatestCommentInTable;

  const sortedTasks = [...tasks].sort((a, b) => {
    const dir = sortAsc ? 1 : -1;
    if (sortBy === 'deadline') return a.deadline.localeCompare(b.deadline) * dir;
    if (sortBy === 'updated') return b.updatedAt.localeCompare(a.updatedAt) * dir;
    const rank = { urgent: 4, high: 3, medium: 2, low: 1 };
    return (rank[b.priority] - rank[a.priority]) * dir;
  });

  const handleSort = (key: 'deadline' | 'priority' | 'updated') => {
    if (sortBy === key) setSortAsc((v) => !v);
    else {
      setSortBy(key);
      setSortAsc(true);
    }
  };

  const visibleIds = sortedTasks.map((t) => t.id);
  const validSelected = selectedIds.filter((id) => visibleIds.includes(id));
  const allSelected = visibleIds.length > 0 && validSelected.length === visibleIds.length;

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : visibleIds);
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyBulkEdit = () => {
    if (validSelected.length === 0) return;
    if (!bulkStatus && !bulkPriority && !bulkAssignee) return;
    bulkUpdateTasks(validSelected, {
      status: bulkStatus || undefined,
      priority: bulkPriority || undefined,
      assignedToId: bulkAssignee || undefined,
    });
    setBulkStatus('');
    setBulkPriority('');
    setBulkAssignee('');
    setSelectedIds([]);
  };

  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No matching tasks found"
        description="Adjust your filters or add a new task across any of the six NorthSync companies."
        actionLabel="Add task"
        onAction={onCreateTask}
      />
    );
  }

  return (
    <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
      <div className="flex items-center justify-between border-b border-[#F0F1F6] px-4 py-2.5 dark:border-[#212533]">
        <p className="text-xs font-medium text-[#647087] tabular-nums dark:text-[#9AA3B5]">
          Showing <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{tasks.length}</span> tasks
        </p>
        <label className="flex items-center gap-2 text-xs text-[#647087] cursor-pointer dark:text-[#9AA3B5]">
          <input
            type="checkbox"
            checked={showComment}
            onChange={(e) => updateSettings({ showLatestCommentInTable: e.target.checked })}
            className="h-3.5 w-3.5 rounded border-slate-300 accent-[#624CD4]"
          />
          <span>Show latest comment</span>
        </label>
      </div>

      {/* Bulk Edit Toolbar */}
      {validSelected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#D3CCF8] bg-[#F4F2FE] px-4 py-2.5 dark:border-[#7661E2]/40 dark:bg-[#7661E2]/15">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#4F3BB8] dark:text-[#CFC6FD]">
            <span className="tabular-nums">{validSelected.length} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded p-0.5 hover:bg-white/60 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Clear selection"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkStatus}
              onChange={(e) => setBulkStatus(e.target.value as TaskStatus | '')}
              className="rounded-lg border border-[#D7CFFA] bg-white px-2 py-1 text-[11px] font-medium dark:border-[#2A3042] dark:bg-[#1C202D]"
            >
              <option value="">Set status...</option>
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>{STATUS_META[s].label}</option>
              ))}
            </select>

            <select
              value={bulkPriority}
              onChange={(e) => setBulkPriority(e.target.value as TaskPriority | '')}
              className="rounded-lg border border-[#D7CFFA] bg-white px-2 py-1 text-[11px] font-medium dark:border-[#2A3042] dark:bg-[#1C202D]"
            >
              <option value="">Set priority...</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </select>

            <select
              value={bulkAssignee}
              onChange={(e) => setBulkAssignee(e.target.value)}
              className="rounded-lg border border-[#D7CFFA] bg-white px-2 py-1 text-[11px] font-medium dark:border-[#2A3042] dark:bg-[#1C202D]"
            >
              <option value="">Reassign to...</option>
              {state.employees.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>

            <button
              type="button"
              disabled={!bulkStatus && !bulkPriority && !bulkAssignee}
              onClick={applyBulkEdit}
              className="rounded-lg bg-[#624CD4] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#533FC0] disabled:opacity-40 cursor-pointer"
            >
              Apply
            </button>

            <button
              type="button"
              onClick={() => {
                bulkUpdateTasks(validSelected, { archived: true });
                setSelectedIds([]);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-500/20 dark:text-amber-300 cursor-pointer"
            >
              <Archive className="h-3 w-3" /> Archive
            </button>
          </div>
        </div>
      )}

      <div className="custom-scrollbar overflow-x-auto">
        <table className="w-full min-w-[860px] text-left border-collapse">
          <thead>
            <tr className="border-b border-[#ECEEF4] bg-[#FAFBFD] text-[11px] font-medium text-[#6E778B] dark:border-[#212533] dark:bg-[#181B25] dark:text-[#8E96AA]">
              <th className="py-2.5 pl-4 pr-1 w-9">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={toggleAll}
                  aria-label="Select all tasks"
                  className="h-3.5 w-3.5 rounded accent-[#624CD4] cursor-pointer"
                />
              </th>
              <th className="py-2.5 px-2 w-24">Code</th>
              <th className="py-2.5 px-3">Task</th>
              <th className="py-2.5 px-3 w-40">Company</th>
              <th className="py-2.5 px-3 w-36">Assignee</th>
              <th className="py-2.5 px-3 w-28">
                <button onClick={() => handleSort('priority')} className="inline-flex items-center gap-1 hover:text-[#171923] dark:hover:text-white cursor-pointer">
                  Priority <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 w-28">
                <button onClick={() => handleSort('deadline')} className="inline-flex items-center gap-1 hover:text-[#171923] dark:hover:text-white cursor-pointer">
                  Deadline <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="py-2.5 px-3 w-44">Status</th>
              <th className="py-2.5 px-3 w-20 text-right pr-4">Progress</th>
              {showComment && <th className="py-2.5 px-3 w-56">Latest Comment</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F2F7] dark:divide-[#202432]">
            {sortedTasks.map((task) => {
              const company = getCompany(task.companyId);
              const assignee = getEmployee(task.assignedToId);
              const overdue = isTaskOverdue(task, state.settings.timezone);
              const sub = getTaskSubtaskProgress(task);
              const latestComment = task.comments[task.comments.length - 1];
              const latestAuthor = latestComment ? getEmployee(latestComment.authorId) : undefined;

              const isSelected = validSelected.includes(task.id);

              return (
                <tr
                  key={task.id}
                  onClick={() => onSelectTask(task.id)}
                  className={`group cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#FAF9FF] dark:bg-[#1C1D2D]'
                      : 'hover:bg-[#F7F8FC] dark:hover:bg-[#1A1E29]'
                  }`}
                >
                  <td
                    className="py-2.5 pl-4 pr-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleRow(task.id)}
                      aria-label={`Select ${task.title}`}
                      className="h-3.5 w-3.5 rounded accent-[#624CD4] cursor-pointer"
                    />
                  </td>
                  <td className="py-2.5 px-2 font-mono text-[11px] font-medium text-[#7B8396] dark:text-[#8E96AA]">
                    <div className="flex items-center gap-1">
                      <span>{task.code}</span>
                      {task.requiresFinalApproval && task.approvalStatus !== 'approved' && (
                        <span title="Approval required" className="inline-flex">
                          <Lock className="h-3 w-3 text-amber-500" />
                        </span>
                      )}
                      {task.isBlocked && (
                        <span title="Blocked" className="inline-flex">
                          <AlertCircle className="h-3 w-3 text-red-500" />
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="min-w-0">
                      <p className="truncate max-w-[260px] text-[13px] font-medium text-[#171923] group-hover:text-[#4F3BB8] dark:text-[#EEF0F4] dark:group-hover:text-[#CFC6FD]">
                        {task.title}
                      </p>
                      <p className="text-[11px] text-[#7B8396] dark:text-[#8E96AA]">
                        {task.category} · {task.department}
                      </p>
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <CompanyMark company={company} size="xs" />
                      <span className="truncate text-xs text-[#4B5565] dark:text-[#CBD5E1]">{company?.name}</span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar employee={assignee} size="xs" />
                      <span className="truncate text-xs text-[#334155] dark:text-[#CBD5E1]">{assignee?.name || 'Unassigned'}</span>
                    </div>
                  </td>

                  <td className="py-2.5 px-3">
                    <PrioritySignal priority={task.priority} />
                  </td>

                  <td className="py-2.5 px-3 tabular-nums">
                    <span className={`text-xs font-medium ${overdue ? 'text-red-600 dark:text-red-400' : 'text-[#4B5565] dark:text-[#CBD5E1]'}`}>
                      {formatShortDate(task.deadline)}
                      {overdue && ' · Late'}
                    </span>
                  </td>

                  <td
                    className="py-2.5 px-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={task.status}
                      onChange={(e) => moveTaskStatus(task.id, e.target.value as TaskStatus)}
                      className="w-full rounded-md border border-[#E6E7EF] bg-white px-2 py-1 text-[11px] font-medium focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1E2230] dark:text-[#EEF0F4]"
                      style={{ color: STATUS_META[task.status].textColor }}
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s} className="text-[#171923] dark:text-[#EEF0F4]">
                          {STATUS_META[s].label}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="py-2.5 pl-3 pr-4 text-right tabular-nums">
                    {sub.total > 0 ? (
                      <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">
                        {sub.completed}/{sub.total}
                      </span>
                    ) : (
                      <span className="text-xs text-[#9AA2B5]">—</span>
                    )}
                  </td>

                  {showComment && (
                    <td className="py-2.5 px-3">
                      {latestComment ? (
                        <div className="max-w-[220px]">
                          <p className="truncate text-[11px] text-[#4B5565] dark:text-[#CBD5E1]">
                            <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{latestAuthor?.name.split(' ')[0]}: </span>
                            {latestComment.content}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#A0A8BA]">No comments</span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

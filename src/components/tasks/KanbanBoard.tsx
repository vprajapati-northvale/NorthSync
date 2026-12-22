import React, { useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { AlertCircle, CheckSquare, Clock, Link2, Lock, MessageSquare, PenTool, Plus } from 'lucide-react';
import { Task, TaskStatus } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  formatDurationInStage,
  formatShortDate,
  getTaskSubtaskProgress,
  isTaskOverdue,
  STATUS_META,
  STATUS_ORDER,
} from '@/src/lib/utils';
import { Avatar, CompanyMark, PrioritySignal } from '@/src/components/ui/Primitives';

interface KanbanBoardProps {
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onQuickCreate: (status: TaskStatus) => void;
}

function KanbanCard({
  task,
  onSelect,
  isOverlay = false,
}: {
  task: Task;
  onSelect: () => void;
  isOverlay?: boolean;
}) {
  const { state, getCompany, getEmployee } = useStore();
  const company = getCompany(task.companyId);
  const assignee = getEmployee(task.assignedToId);
  const overdue = isTaskOverdue(task, state.settings.timezone);
  const sub = getTaskSubtaskProgress(task);
  const commentCount = task.comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);
  const prereqs = (task.dependsOnTaskIds || [])
    .map((id) => state.tasks.find((t) => t.id === id))
    .filter((t): t is Task => Boolean(t));
  const openPrereqs = prereqs.filter((p) => p.status !== 'completed');

  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    disabled: isOverlay,
  });

  const style: React.CSSProperties | undefined = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={style}
      {...(isOverlay ? {} : listeners)}
      {...(isOverlay ? {} : attributes)}
      onClick={() => {
        if (!isDragging) onSelect();
      }}
      className={`group rounded-xl border bg-white p-3.5 transition-all cursor-grab active:cursor-grabbing dark:bg-[#13151B] ${
        isOverlay
          ? 'border-[#624CD4] shadow-lg rotate-[0.8deg]'
          : isDragging
            ? 'opacity-30 border-dashed border-[#624CD4]'
            : 'border-[#ECEEF2] hover:border-[#D3D7E2] dark:border-[#1E2028] dark:hover:border-[#2E3240]'
      }`}
    >
      {/* Top line: Task code + Assignee avatar (Linear style) */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="font-mono text-[11px] font-medium text-[#7B8396] dark:text-[#8E96AA]">{task.code}</span>
          {task.requiresFinalApproval && task.approvalStatus !== 'approved' && (
            <span title="Requires final approval before completion" className="text-amber-600 dark:text-amber-400">
              <Lock className="h-3 w-3" />
            </span>
          )}
          {task.isBlocked && (
            <span title={task.blockerNote || 'Blocked'} className="text-red-500">
              <AlertCircle className="h-3 w-3" />
            </span>
          )}
          {prereqs.length > 0 && (
            <span
              title={
                openPrereqs.length > 0
                  ? `Waiting on ${openPrereqs.map((p) => p.code).join(', ')}`
                  : `All ${prereqs.length} prerequisites complete`
              }
              className={openPrereqs.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[#9AA0B0]'}
            >
              <Link2 className="h-3 w-3" />
            </span>
          )}
        </div>
        <Avatar employee={assignee} size="xs" />
      </div>

      {/* Title */}
      <h4 className="mb-2.5 line-clamp-2 text-[13px] font-semibold leading-snug text-[#171923] group-hover:text-[#4F3BB8] transition-colors dark:text-[#EEF0F4] dark:group-hover:text-[#CFC6FD]">
        {task.title}
      </h4>

      {/* Subtle metadata row (Company + category, clean unboxed) */}
      <div className="mb-2.5 flex items-center gap-1.5 text-[11px] text-[#647087] dark:text-[#9AA3B5] min-w-0">
        <CompanyMark company={company} size="xs" />
        <span className="truncate font-medium">{company?.shortCode || 'NV'}</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">{task.category}</span>
      </div>

      {/* Editorial snippet for Content Writing tasks */}
      {(task.status === 'content_writing' || (task.category === 'Content' && (task.socialMedia?.caption || task.socialMedia?.script))) && (
        <div className="mb-2.5 flex items-center gap-1.5 rounded-lg bg-[#F0FDFA] px-2 py-1 text-[11px] text-[#0F766E] dark:bg-teal-500/10 dark:text-teal-300">
          <PenTool className="h-3 w-3 shrink-0" />
          <span className="truncate">
            {task.socialMedia?.caption || task.socialMedia?.script
              ? task.socialMedia?.caption || task.socialMedia?.script
              : task.socialMedia?.platform
                ? `${task.socialMedia.platform}${task.socialMedia.contentFormat ? ` · ${task.socialMedia.contentFormat}` : ''} draft`
                : 'Ready for content writer'}
          </span>
        </div>
      )}

      {/* Subtask mini progress bar when task has subtasks */}
      {sub.total > 0 && (
        <div className="mb-2.5 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-[#7B8396] dark:text-[#8E96AA]">
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              Subtasks
            </span>
            <span className="tabular-nums font-medium">
              {sub.completed}/{sub.total}
            </span>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#262B3A]">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${sub.percent}%`,
                backgroundColor: sub.percent === 100 ? '#22C55E' : company?.color || '#7661E2',
              }}
            />
          </div>
        </div>
      )}

      {/* Footer: Priority, Deadline, Comments, Stage duration */}
      <div className="flex items-center justify-between gap-2 border-t border-[#F2F3F7] pt-2 dark:border-[#222736]">
        <div className="flex items-center gap-2">
          <PrioritySignal priority={task.priority} showLabel={false} />
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium tabular-nums ${
              overdue
                ? 'text-red-600 dark:text-red-400'
                : 'text-[#647087] dark:text-[#9AA3B5]'
            }`}
          >
            <Clock className="h-3 w-3" />
            {formatShortDate(task.deadline)}
            {overdue && <span className="font-semibold">· Late</span>}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-[#8B93A7] tabular-nums dark:text-[#7E879D]">
          <span title="Time in current stage">{formatDurationInStage(task.stageEnteredAt)}</span>
          {commentCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="h-3 w-3" />
              {commentCount}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function KanbanColumn({
  status,
  tasks,
  onSelectTask,
  onQuickCreate,
}: {
  status: TaskStatus;
  tasks: Task[];
  onSelectTask: (taskId: string) => void;
  onQuickCreate: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const meta = STATUS_META[status];

  return (
    <div
      ref={setNodeRef}
      className={`flex w-[272px] shrink-0 flex-col rounded-xl transition-colors ${
        isOver
          ? 'bg-[#F2F0FE]/70 ring-1 ring-inset ring-[#624CD4]/35 dark:bg-[#624CD4]/10'
          : 'bg-transparent'
      }`}
    >
      {/* Column header */}
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          {status === 'content_writing' ? (
            <PenTool className="h-3 w-3 shrink-0 text-[#0D9488] dark:text-teal-400" />
          ) : (
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: meta.dotColor }} />
          )}
          <h3 className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{meta.label}</h3>
          <span className="text-[11px] font-medium text-[#8B93A7] tabular-nums">{tasks.length}</span>
        </div>
        <button
          onClick={onQuickCreate}
          title={`Add task in ${meta.label}`}
          className="rounded-md p-1 text-[#8B93A7] hover:bg-white hover:text-[#171923] dark:hover:bg-[#1F2433] dark:hover:text-[#EEF0F4] cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Cards */}
      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto px-1 pb-3 min-h-[240px] max-h-[calc(100vh-260px)]">
        {tasks.length === 0 ? (
          status === 'content_writing' ? (
            <button
              type="button"
              onClick={onQuickCreate}
              className="flex h-20 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-teal-200 bg-teal-50/40 px-3 text-[11px] font-medium text-teal-700 transition-colors hover:border-teal-300 hover:bg-teal-50 dark:border-teal-500/30 dark:bg-teal-500/5 dark:text-teal-300 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1">
                <Plus className="h-3 w-3" /> Add writing task
              </span>
              <span className="text-[10px] font-normal text-teal-600/80 dark:text-teal-400/75">
                Assign copy, captions or scripts
              </span>
            </button>
          ) : (
            <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-[#E6E8EE] text-[11px] text-[#9AA0B0] dark:border-[#20232C] dark:text-[#5B6275]">
              Empty
            </div>
          )
        ) : (
          tasks.map((task) => <KanbanCard key={task.id} task={task} onSelect={() => onSelectTask(task.id)} />)
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({ tasks, onSelectTask, onQuickCreate }: KanbanBoardProps) {
  const { moveTaskStatus } = useStore();
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    })
  );

  const grouped = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      briefing: [],
      pending: [],
      content_writing: [],
      in_progress: [],
      under_review: [],
      changes_required: [],
      final_approval_pending: [],
      approved: [],
      completed: [],
      on_hold: [],
    };
    tasks.forEach((t) => {
      if (map[t.status]) map[t.status].push(t);
    });
    return map;
  }, [tasks]);

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) : undefined;

  const handleDragStart = (event: DragStartEvent) => {
    setActiveTaskId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveTaskId(null);
    const { active, over } = event;
    if (!over) return;
    const targetStatus = String(over.id) as TaskStatus;
    if (STATUS_ORDER.includes(targetStatus)) {
      moveTaskStatus(String(active.id), targetStatus);
    }
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="custom-scrollbar flex gap-3 overflow-x-auto pb-4">
        {STATUS_ORDER.map((status) => (
          <KanbanColumn
            key={status}
            status={status}
            tasks={grouped[status]}
            onSelectTask={onSelectTask}
            onQuickCreate={() => onQuickCreate(status)}
          />
        ))}
      </div>

      <DragOverlay>
        {activeTask ? <KanbanCard task={activeTask} onSelect={() => {}} isOverlay /> : null}
      </DragOverlay>
    </DndContext>
  );
}

export type UserRole =
  | 'Director'
  | 'Manager'
  | 'Administrator'
  | 'Chartered Accountant (CA)'
  | 'Company Secretary (CS)'
  | 'Social Media Manager'
  | 'Content Writer'
  | 'Content Creator'
  | 'Graphic Designer'
  | 'UI/UX Designer'
  | 'Developer'
  | 'Video Editor'
  | 'Operations Associate';

export type AccessStatus = 'pending' | 'approved' | 'rejected';

export type TaskStatus =
  | 'briefing'
  | 'pending'
  | 'content_writing'
  | 'in_progress'
  | 'under_review'
  | 'changes_required'
  | 'final_approval_pending'
  | 'approved'
  | 'completed'
  | 'on_hold';

export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export type DefaultCategory =
  | 'Website'
  | 'Social Media'
  | 'Compliance'
  | 'Finance'
  | 'Graphic Design'
  | 'Video'
  | 'Content'
  | 'Development'
  | 'Documentation'
  | 'General Tasks';

export type Department =
  | 'Leadership'
  | 'Finance & Compliance'
  | 'Corporate Secretarial'
  | 'Marketing & Social'
  | 'Content & Editorial'
  | 'Design & Creative'
  | 'Engineering & Web'
  | 'Operations';

export type NavPage =
  | 'dashboard'
  | 'my-workspace'
  | 'tasks'
  | 'approvals'
  | 'calendar'
  | 'daily-summary'
  | 'team'
  | 'notifications'
  | 'company'
  | 'settings';

export type TaskViewMode = 'board' | 'table' | 'calendar' | 'roadmap';

export interface Company {
  id: string;
  name: string;
  shortCode: string;
  color: string;
  softBg: string;
  sector: string;
  archived?: boolean;
  createdAt: string;
}

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  department: Department;
  initials: string;
  avatarBg: string;
  avatarText: string;
  companyIds: string[];
  permissions: {
    canApproveFinal: boolean;
    canManageUsers: boolean;
    canManageCompanies: boolean;
    canViewAllCompanies: boolean;
  };
  weeklyCapacityHours?: number;
  timezone?: string;
  accessStatus?: AccessStatus;
  requestNote?: string;
  requestedAt?: string;
  approvedById?: string;
}

export interface SubtaskComment {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export interface Subtask {
  id: string;
  title: string;
  assigneeId: string;
  status: TaskStatus;
  deadline: string; // YYYY-MM-DD
  completedAt?: string;
  completedBy?: string;
  comments: SubtaskComment[];
}

export interface Attachment {
  id: string;
  label: string;
  url: string;
  type: 'file' | 'link';
  uploadedBy: string;
  uploadedAt: string;
}

export interface CommentReply {
  id: string;
  authorId: string;
  content: string;
  createdAt: string;
}

export interface TaskComment {
  id: string;
  authorId: string;
  content: string;
  type: 'comment' | 'issue' | 'clarification' | 'handover' | 'approval';
  mentions: string[]; // employeeIds
  attachments?: Attachment[];
  createdAt: string;
  replies: CommentReply[];
  pinned?: boolean;
  pinnedAt?: string;
  pinnedById?: string;
  readBy?: string[]; // employeeIds who have viewed this comment
}

export interface ApprovalRecord {
  id: string;
  approverId: string;
  decision: 'approved' | 'changes_requested';
  stage: string;
  comment: string;
  timestamp: string;
}

export interface WorkflowStage {
  id: string;
  name: string;
  defaultRole?: UserRole;
  requiresApproval?: boolean;
  statusMapping: TaskStatus;
}

export interface WorkflowTemplate {
  id: string;
  name: string;
  description: string;
  category: string;
  stages: WorkflowStage[];
}

export interface SocialMediaFields {
  platform?: 'Instagram' | 'LinkedIn' | 'YouTube' | 'X (Twitter)' | 'Facebook' | 'Multi-Platform';
  contentFormat?: 'Static Post' | 'Carousel' | 'Reel / Short' | 'Video' | 'Story' | 'Article';
  caption?: string;
  script?: string;
  creativeReference?: string;
  scheduledPublishDate?: string;
  publishedPostLink?: string;
}

export interface TimeEntry {
  id: string;
  taskId: string;
  employeeId: string;
  minutes: number;
  note?: string;
  startedAt: string;
  endedAt: string;
  source: 'timer' | 'manual';
}

export interface Task {
  id: string;
  code: string; // e.g. NV-104
  title: string;
  companyId: string;
  department: Department;
  category: string;
  briefing: string;
  requestedById: string;
  assignedToId: string;
  previousAssigneeIds: string[];
  reviewerId?: string;
  nextAssigneeId?: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  stageEnteredAt: string;
  priority: TaskPriority;
  startDate: string; // YYYY-MM-DD
  deadline: string; // YYYY-MM-DD
  scheduledHour?: number; // 7..18 for personal timeline
  durationHours?: number; // for personal timeline
  estimatedHours: number;
  actualHours: number;
  status: TaskStatus;
  workflowTemplateId?: string;
  currentStageIndex?: number;
  requiresFinalApproval: boolean;
  approvalStatus: 'none' | 'awaiting' | 'approved' | 'changes_requested';
  materiallyChangedSinceApproval?: boolean;
  approvalHistory: ApprovalRecord[];
  subtasks: Subtask[];
  attachments: Attachment[];
  comments: TaskComment[];
  socialMedia?: SocialMediaFields;
  isBlocked?: boolean;
  blockerNote?: string;
  dependsOnTaskIds?: string[];
  completedAt?: string;
  archived?: boolean;
  archivedAt?: string;
}

export interface TaskTemplate {
  id: string;
  name: string;
  title: string;
  companyId?: string;
  department: Department;
  category: string;
  briefing: string;
  priority: TaskPriority;
  estimatedHours: number;
  workflowTemplateId?: string;
  requiresFinalApproval: boolean;
  subtasks: Array<{ title: string }>;
  createdAt: string;
}

export type ActivityAction =
  | 'task_created'
  | 'briefing_added'
  | 'task_assigned'
  | 'work_started'
  | 'work_paused'
  | 'subtask_completed'
  | 'subtask_added'
  | 'subtask_updated'
  | 'subtask_deleted'
  | 'comment_added'
  | 'comment_pinned'
  | 'comment_unpinned'
  | 'issue_reported'
  | 'task_transferred'
  | 'content_submitted'
  | 'status_changed'
  | 'approval_requested'
  | 'approval_nudged'
  | 'approval_escalated'
  | 'design_approved'
  | 'task_approved'
  | 'changes_requested'
  | 'deadline_modified'
  | 'document_uploaded'
  | 'website_updated'
  | 'task_completed'
  | 'task_archived'
  | 'task_restored'
  | 'task_duplicated'
  | 'post_published'
  | 'time_logged';

export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually';

export interface RecurringRule {
  id: string;
  title: string;
  companyId: string;
  department: Department;
  category: string;
  briefing: string;
  assignedToId: string;
  reviewerId?: string;
  priority: TaskPriority;
  frequency: RecurrenceFrequency;
  nextDueDate: string; // YYYY-MM-DD
  estimatedHours: number;
  workflowTemplateId?: string;
  requiresFinalApproval: boolean;
  active: boolean;
  lastGeneratedAt?: string;
  createdById: string;
  createdAt: string;
}

export interface ActivityEvent {
  id: string;
  taskId: string;
  taskCode: string;
  taskTitle: string;
  companyId: string;
  department: Department;
  actorId: string;
  action: ActivityAction;
  summary: string;
  previousValue?: string;
  newValue?: string;
  comment?: string;
  timestamp: string; // ISO string
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  type:
    | 'assignment'
    | 'handover'
    | 'approval_requested'
    | 'approval_received'
    | 'changes_requested'
    | 'mention'
    | 'comment'
    | 'deadline'
    | 'overdue'
    | 'blocked';
  title: string;
  message: string;
  taskId?: string;
  taskCode?: string;
  read: boolean;
  createdAt: string;
}

export interface AppSettings {
  timezone: string;
  theme: 'light' | 'dark';
  showLatestCommentInTable: boolean;
  sidebarCollapsed: boolean;
  stalledApprovalHours: number;
}

export interface ActiveTimer {
  taskId: string;
  employeeId: string;
  startedAt: string; // ISO
  elapsedSecondsBeforePause: number;
  running: boolean;
}

export interface SavedFilterView {
  id: string;
  name: string;
  filters: Partial<TaskFilters>;
  shared: boolean;
  createdById: string;
  createdAt: string;
}

export interface AppState {
  companies: Company[];
  employees: Employee[];
  categories: string[];
  workflowTemplates: WorkflowTemplate[];
  taskTemplates: TaskTemplate[];
  recurringRules: RecurringRule[];
  savedViews: SavedFilterView[];
  tasks: Task[];
  activities: ActivityEvent[];
  notifications: NotificationItem[];
  timeEntries: TimeEntry[];
  currentUserId: string;
  settings: AppSettings;
  activeTimer: ActiveTimer | null;
}

export interface TaskFilters {
  search: string;
  companyId: string;
  employeeId: string;
  department: string;
  category: string;
  status: string;
  priority: string;
  requestedById: string;
  reviewerId: string;
  quickFilter: 'all' | 'my_tasks' | 'due_today' | 'overdue' | 'awaiting_approval' | 'recently_updated';
  deadlineFrom: string;
  deadlineTo: string;
  showArchived?: boolean;
}

export const INITIAL_FILTERS: TaskFilters = {
  search: '',
  companyId: 'all',
  employeeId: 'all',
  department: 'all',
  category: 'all',
  status: 'all',
  priority: 'all',
  requestedById: 'all',
  reviewerId: 'all',
  quickFilter: 'all',
  deadlineFrom: '',
  deadlineTo: '',
  showArchived: false,
};

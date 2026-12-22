import { ActivityAction, ActivityEvent, Company, Employee, Task, TaskPriority, TaskStatus, UserRole } from '@/src/types/models';
import { jsPDF } from 'jspdf';

export const STATUS_ORDER: TaskStatus[] = [
  'briefing',
  'pending',
  'content_writing',
  'in_progress',
  'under_review',
  'changes_required',
  'final_approval_pending',
  'approved',
  'completed',
  'on_hold',
];

export interface StatusMeta {
  label: string;
  shortLabel: string;
  dotColor: string;
  textColor: string;
  softBg: string;
  borderColor: string;
  darkText: string;
  darkBg: string;
}

export const STATUS_META: Record<TaskStatus, StatusMeta> = {
  briefing: {
    label: 'Briefing',
    shortLabel: 'Briefing',
    dotColor: '#8B8FA3',
    textColor: '#4B5563',
    softBg: '#F3F4F6',
    borderColor: '#E5E7EB',
    darkText: '#CBD5E1',
    darkBg: 'rgba(148,163,184,0.14)',
  },
  pending: {
    label: 'Pending',
    shortLabel: 'Pending',
    dotColor: '#60A5FA',
    textColor: '#1D4ED8',
    softBg: '#EFF6FF',
    borderColor: '#DBEAFE',
    darkText: '#93C5FD',
    darkBg: 'rgba(59,130,246,0.15)',
  },
  content_writing: {
    label: 'Content Writing',
    shortLabel: 'Writing',
    dotColor: '#0D9488',
    textColor: '#0F766E',
    softBg: '#F0FDFA',
    borderColor: '#CCFBF1',
    darkText: '#5EEAD4',
    darkBg: 'rgba(13,148,136,0.16)',
  },
  in_progress: {
    label: 'In Progress',
    shortLabel: 'In Progress',
    dotColor: '#7661E2',
    textColor: '#5B45D6',
    softBg: '#F4F2FE',
    borderColor: '#E3DEFC',
    darkText: '#B7A9FA',
    darkBg: 'rgba(118,97,226,0.18)',
  },
  under_review: {
    label: 'Under Review',
    shortLabel: 'Review',
    dotColor: '#F59E0B',
    textColor: '#B45309',
    softBg: '#FFFBEB',
    borderColor: '#FDE68A',
    darkText: '#FCD34D',
    darkBg: 'rgba(245,158,11,0.15)',
  },
  changes_required: {
    label: 'Changes Required',
    shortLabel: 'Changes',
    dotColor: '#EF4444',
    textColor: '#B91C1C',
    softBg: '#FEF2F2',
    borderColor: '#FECACA',
    darkText: '#FCA5A5',
    darkBg: 'rgba(239,68,68,0.15)',
  },
  final_approval_pending: {
    label: 'Final Approval Pending',
    shortLabel: 'Final Approval',
    dotColor: '#D97706',
    textColor: '#92400E',
    softBg: '#FEF3C7',
    borderColor: '#FCD34D',
    darkText: '#FBBF24',
    darkBg: 'rgba(217,119,6,0.18)',
  },
  approved: {
    label: 'Approved',
    shortLabel: 'Approved',
    dotColor: '#10B981',
    textColor: '#047857',
    softBg: '#ECFDF5',
    borderColor: '#A7F3D0',
    darkText: '#6EE7B7',
    darkBg: 'rgba(16,185,129,0.16)',
  },
  completed: {
    label: 'Completed',
    shortLabel: 'Completed',
    dotColor: '#22C55E',
    textColor: '#15803D',
    softBg: '#F0FDF4',
    borderColor: '#BBF7D0',
    darkText: '#86EFAC',
    darkBg: 'rgba(34,197,94,0.15)',
  },
  on_hold: {
    label: 'On Hold',
    shortLabel: 'On Hold',
    dotColor: '#9CA3AF',
    textColor: '#52525B',
    softBg: '#F4F4F5',
    borderColor: '#E4E4E7',
    darkText: '#A1A1AA',
    darkBg: 'rgba(161,161,170,0.14)',
  },
};

export const PRIORITY_META: Record<TaskPriority, { label: string; color: string; bg: string; darkText: string; darkBg: string }> = {
  low: { label: 'Low', color: '#2563EB', bg: '#EFF6FF', darkText: '#93C5FD', darkBg: 'rgba(37,99,235,0.15)' },
  medium: { label: 'Medium', color: '#D97706', bg: '#FFFBEB', darkText: '#FCD34D', darkBg: 'rgba(217,119,6,0.15)' },
  high: { label: 'High', color: '#EA580C', bg: '#FFF7ED', darkText: '#FDBA74', darkBg: 'rgba(234,88,12,0.16)' },
  urgent: { label: 'Urgent', color: '#DC2626', bg: '#FEF2F2', darkText: '#FCA5A5', darkBg: 'rgba(220,38,38,0.16)' },
};

export const ACTION_LABELS: Record<ActivityAction, string> = {
  task_created: 'Task created',
  briefing_added: 'Briefing added',
  task_assigned: 'Task assigned',
  work_started: 'Work started',
  work_paused: 'Work paused',
  subtask_completed: 'Subtask completed',
  subtask_added: 'Subtask added',
  subtask_updated: 'Subtask updated',
  subtask_deleted: 'Subtask removed',
  comment_added: 'Comment added',
  comment_pinned: 'Comment pinned',
  comment_unpinned: 'Comment unpinned',
  issue_reported: 'Issue reported',
  task_transferred: 'Task transferred',
  content_submitted: 'Submitted for review',
  status_changed: 'Status updated',
  approval_requested: 'Approval requested',
  approval_nudged: 'Reviewer nudged',
  approval_escalated: 'SLA escalated',
  design_approved: 'Design approved',
  task_approved: 'Task approved',
  changes_requested: 'Changes requested',
  deadline_modified: 'Deadline modified',
  document_uploaded: 'Document uploaded',
  website_updated: 'Website updated',
  task_completed: 'Task completed',
  task_archived: 'Task archived',
  task_restored: 'Task restored',
  task_duplicated: 'Task duplicated',
  post_published: 'Post published',
  time_logged: 'Time logged',
};

export const DEPARTMENTS = [
  'Leadership',
  'Finance & Compliance',
  'Corporate Secretarial',
  'Marketing & Social',
  'Content & Editorial',
  'Design & Creative',
  'Engineering & Web',
  'Operations',
] as const;

export const ROLES = [
  'Director',
  'Manager',
  'Administrator',
  'Chartered Accountant (CA)',
  'Company Secretary (CS)',
  'Social Media Manager',
  'Content Writer',
  'Content Creator',
  'Graphic Designer',
  'UI/UX Designer',
  'Developer',
  'Video Editor',
  'Operations Associate',
] as const;

export const TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'India Standard Time (Asia/Kolkata, IST)' },
  { value: 'Asia/Dubai', label: 'Gulf Standard Time (Asia/Dubai, GST)' },
  { value: 'Europe/London', label: 'United Kingdom (Europe/London)' },
  { value: 'America/New_York', label: 'Eastern Time (America/New_York)' },
  { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
];

export function getTodayDateKey(timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getDateKeyInTz(isoString: string, timezone = 'Asia/Kolkata'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(isoString));
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${d}`;
  } catch {
    return isoString.slice(0, 10);
  }
}

export function offsetDateKey(daysOffset: number, baseDate?: string): string {
  const base = baseDate ? new Date(`${baseDate}T12:00:00Z`) : new Date();
  base.setUTCDate(base.getUTCDate() + daysOffset);
  return base.toISOString().slice(0, 10);
}

export function isTaskOverdue(task: Task, timezone = 'Asia/Kolkata'): boolean {
  if (task.status === 'completed') return false;
  if (!task.deadline) return false;
  const today = getTodayDateKey(timezone);
  return task.deadline < today;
}

export function isTaskDueToday(task: Task, timezone = 'Asia/Kolkata'): boolean {
  if (task.status === 'completed') return false;
  return task.deadline === getTodayDateKey(timezone);
}

export function getTaskSubtaskProgress(task: Task): { completed: number; total: number; percent: number } {
  const total = task.subtasks.length;
  if (total === 0) {
    return { completed: 0, total: 0, percent: task.status === 'completed' ? 100 : 0 };
  }
  const completed = task.subtasks.filter((s) => s.status === 'completed').length;
  return { completed, total, percent: Math.round((completed / total) * 100) };
}

export function formatShortDate(dateKey: string): string {
  if (!dateKey) return '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatLongDate(dateKey: string): string {
  if (!dateKey) return '—';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

export function formatTime(isoString: string, timezone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function formatDateTime(isoString: string, timezone = 'Asia/Kolkata'): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function formatDurationInStage(stageEnteredAt: string): string {
  const diffMs = Date.now() - new Date(stageEnteredAt).getTime();
  if (diffMs < 0) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export function getGreeting(timezone = 'Asia/Kolkata'): string {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: timezone,
    }).format(new Date());
    const hour = Number(hourStr);
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  } catch {
    return 'Good day';
  }
}

export function formatTimerSeconds(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function exportSummaryToCSV(
  events: ActivityEvent[],
  employees: Employee[],
  companies: Company[],
  timezone: string,
  filenameLabel: string
) {
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const compMap = new Map(companies.map((c) => [c.id, c]));

  const headers = ['Date', 'Time', 'Company', 'Department', 'Employee', 'Role', 'Task Code', 'Task Title', 'Action', 'Summary', 'Previous Value', 'New Value', 'Comment'];
  const escapeCsv = (val: string) => `"${(val ?? '').replace(/"/g, '""')}"`;

  const rows = events.map((ev) => {
    const emp = empMap.get(ev.actorId);
    const comp = compMap.get(ev.companyId);
    return [
      getDateKeyInTz(ev.timestamp, timezone),
      formatTime(ev.timestamp, timezone),
      comp?.name || ev.companyId,
      ev.department,
      emp?.name || ev.actorId,
      emp?.role || '',
      ev.taskCode,
      ev.taskTitle,
      ACTION_LABELS[ev.action] || ev.action,
      ev.summary,
      ev.previousValue || '',
      ev.newValue || '',
      ev.comment || '',
    ]
      .map(escapeCsv)
      .join(',');
  });

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `northsync-daily-summary-${filenameLabel}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportSummaryToPDF(
  events: ActivityEvent[],
  employees: Employee[],
  companies: Company[],
  timezone: string,
  title: string,
  filenameLabel: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const compMap = new Map(companies.map((c) => [c.id, c]));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(23, 25, 35);
  doc.text('NorthSync — Master Tracker', 40, 44);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(98, 76, 212);
  doc.text(`Director's Daily Summary · ${title}`, 40, 62);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Total recorded events: ${events.length}  |  Timezone: ${timezone}  |  Generated: ${formatDateTime(new Date().toISOString(), timezone)}`, 40, 78);

  doc.setDrawColor(230, 231, 239);
  doc.line(40, 88, 555, 88);

  let y = 110;
  const pageHeight = doc.internal.pageSize.height;

  events.forEach((ev) => {
    if (y > pageHeight - 64) {
      doc.addPage();
      y = 48;
    }
    const emp = empMap.get(ev.actorId);
    const comp = compMap.get(ev.companyId);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(23, 25, 35);
    const headerLine = `${formatTime(ev.timestamp, timezone)}  ·  ${emp?.name || 'Team'} (${emp?.role || ''})  ·  ${comp?.name || ''}`;
    doc.text(headerLine.slice(0, 95), 40, y);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60, 66, 87);
    const detail = `[${ev.taskCode}] ${ev.taskTitle} — ${ev.summary}`;
    const wrapped = doc.splitTextToSize(detail, 510);
    doc.text(wrapped, 40, y + 13);
    y += 13 + wrapped.length * 11;

    if (ev.comment) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const commentLines = doc.splitTextToSize(`Note: "${ev.comment}"`, 500);
      doc.text(commentLines, 50, y + 2);
      y += commentLines.length * 10 + 4;
    }

    doc.setDrawColor(240, 241, 245);
    doc.line(40, y + 4, 555, y + 4);
    y += 16;
  });

  doc.save(`northsync-daily-summary-${filenameLabel}.pdf`);
}

export const FREQUENCY_LABELS: Record<'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually', string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annually: 'Annually',
};

export function getNextRecurrenceDate(
  dateKey: string,
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annually'
): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (frequency === 'daily') dt.setUTCDate(dt.getUTCDate() + 1);
  else if (frequency === 'weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (frequency === 'monthly') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (frequency === 'quarterly') dt.setUTCMonth(dt.getUTCMonth() + 3);
  else if (frequency === 'annually') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString().slice(0, 10);
}

export function getHoursInStage(stageEnteredAt: string): number {
  const diffMs = Date.now() - new Date(stageEnteredAt).getTime();
  return Math.max(0, diffMs / (1000 * 60 * 60));
}

export function diffDaysBetween(startKey: string, endKey: string): number {
  const [y1, m1, d1] = startKey.split('-').map(Number);
  const [y2, m2, d2] = endKey.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  const ms1 = Date.UTC(y1, m1 - 1, d1);
  const ms2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((ms2 - ms1) / (1000 * 60 * 60 * 24));
}

const COMPANY_SHORTCODE_ORDER: Record<string, number> = {
  VSE: 0,
  NV: 1,
  NCP: 2,
  HNY: 3,
  INT: 4,
  NXG: 5,
  DESK: 6,
};

const COMPANY_ID_ORDER: Record<string, number> = {
  'comp-vse': 0,
  'comp-northvale': 1,
  'comp-ncp': 2,
  'comp-honeyverse': 3,
  'comp-integra': 4,
  'comp-nexa': 5,
  'comp-northsync-desk': 6,
};

export function normalizeCompanyName(name: string): string {
  if (!name) return name;
  return name.toLowerCase() === 'honeyverse' ? 'HoneyVerse' : name;
}

export function sortCompanies(companies: Company[]): Company[] {
  const rank = (c: Company): number => {
    if (c.shortCode && c.shortCode in COMPANY_SHORTCODE_ORDER) {
      return COMPANY_SHORTCODE_ORDER[c.shortCode];
    }
    if (c.id in COMPANY_ID_ORDER) {
      return COMPANY_ID_ORDER[c.id];
    }
    return 100;
  };
  return [...companies].sort((a, b) => {
    const diff = rank(a) - rank(b);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

export function isScopedComplianceRole(role: UserRole): boolean {
  return role === 'Chartered Accountant (CA)' || role === 'Company Secretary (CS)';
}

export function isManagerOrDirector(employee: Employee): boolean {
  return (
    employee.role === 'Director' ||
    employee.role === 'Manager' ||
    employee.role === 'Administrator' ||
    employee.permissions.canManageUsers
  );
}

export function getDefaultPermissionsForRole(role: UserRole): Employee['permissions'] {
  if (role === 'Director' || role === 'Manager') {
    return {
      canApproveFinal: true,
      canManageUsers: true,
      canManageCompanies: true,
      canViewAllCompanies: true,
    };
  }
  if (role === 'Administrator') {
    return {
      canApproveFinal: false,
      canManageUsers: true,
      canManageCompanies: true,
      canViewAllCompanies: true,
    };
  }
  if (isScopedComplianceRole(role)) {
    return {
      canApproveFinal: true,
      canManageUsers: false,
      canManageCompanies: false,
      canViewAllCompanies: false,
    };
  }
  return {
    canApproveFinal: false,
    canManageUsers: false,
    canManageCompanies: false,
    canViewAllCompanies: true,
  };
}

export function canAccessCompany(employee: Employee, companyId: string): boolean {
  if (isScopedComplianceRole(employee.role)) {
    return employee.companyIds.includes(companyId);
  }
  return true;
}

export function filterAccessibleTasks(tasks: Task[], employee: Employee): Task[] {
  if (isScopedComplianceRole(employee.role)) {
    return tasks.filter((t) => employee.companyIds.includes(t.companyId));
  }
  return tasks;
}

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccessStatus,
  ActivityAction,
  ActivityEvent,
  AppSettings,
  AppState,
  Attachment,
  Company,
  Department,
  Employee,
  NotificationItem,
  RecurrenceFrequency,
  RecurringRule,
  SavedFilterView,
  SocialMediaFields,
  Subtask,
  Task,
  TaskComment,
  TaskFilters,
  TaskPriority,
  TaskStatus,
  TaskTemplate,
  TimeEntry,
  UserRole,
  WorkflowStage,
  WorkflowTemplate,
} from '@/src/types/models';
import {
  createInitialSeedState,
  SEED_CATEGORIES,
  SEED_COMPANIES,
  SEED_TASK_TEMPLATES,
  SEED_WORKFLOW_TEMPLATES,
} from '@/src/data/seed';
import {
  generateId,
  getDefaultPermissionsForRole,
  getHoursInStage,
  getNextRecurrenceDate,
  getTodayDateKey,
  isScopedComplianceRole,
  normalizeCompanyName,
  sortCompanies,
  STATUS_META,
} from '@/src/lib/utils';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  clearCalendarAccessToken,
  connectGoogleCalendar,
  db,
  getCalendarAccessToken,
  googleProvider,
  handleFirestoreError,
  OperationType,
  setCalendarAccessToken,
  stripUndefined,
  toIsoString,
  WORKSPACE_ID,
} from '@/src/lib/firebase';
import {
  CalendarAuthError,
  deleteTaskFromGoogleCalendar,
  syncTasksToGoogleCalendar,
  upsertTaskToGoogleCalendar,
} from '@/src/lib/googleCalendar';
import { filterAccessibleTasks } from '@/src/lib/utils';

const STORAGE_KEY = 'norfolk_master_tracker_state_v2';
const BROADCAST_CHANNEL = 'norfolk_master_tracker_sync_v2';
const GCAL_PREFS_KEY = 'northsync_gcal_prefs_v1';

export type CalendarSyncScope = 'my_tasks' | 'all_accessible';

interface CalendarPrefs {
  autoSync: boolean;
  scope: CalendarSyncScope;
  lastSyncedAt: string | null;
}

function loadCalendarPrefs(): CalendarPrefs {
  try {
    const raw = localStorage.getItem(GCAL_PREFS_KEY);
    if (!raw) return { autoSync: false, scope: 'my_tasks', lastSyncedAt: null };
    const parsed = JSON.parse(raw) as Partial<CalendarPrefs>;
    return {
      autoSync: Boolean(parsed.autoSync),
      scope: parsed.scope === 'all_accessible' ? 'all_accessible' : 'my_tasks',
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return { autoSync: false, scope: 'my_tasks', lastSyncedAt: null };
  }
}

function taskCalendarSignature(t: Task): string {
  return [
    t.code,
    t.title,
    t.companyId,
    t.deadline || '',
    t.startDate || '',
    t.scheduledHour ?? '',
    t.durationHours ?? '',
    t.status,
    t.priority,
    t.archived ? '1' : '0',
    t.assignedToId,
  ].join('|');
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'info' | 'success' | 'warning' | 'error';
}

export interface CreateTaskInput {
  title: string;
  companyId: string;
  department: Department;
  category: string;
  briefing: string;
  requestedById: string;
  assignedToId: string;
  reviewerId?: string;
  nextAssigneeId?: string;
  priority: TaskPriority;
  startDate: string;
  deadline: string;
  estimatedHours: number;
  status: TaskStatus;
  workflowTemplateId?: string;
  requiresFinalApproval: boolean;
  subtasks?: Array<{ title: string; assigneeId?: string; deadline?: string }>;
  attachments?: Array<{ label: string; url: string; type: 'file' | 'link' }>;
  socialMedia?: SocialMediaFields;
  scheduledHour?: number;
  durationHours?: number;
}

export interface HandoverPayload {
  action: 'submit_review' | 'request_approval' | 'assign_next' | 'return_changes' | 'complete_stage' | 'mark_published';
  nextAssigneeId?: string;
  reviewerId?: string;
  comment: string;
  publishedPostLink?: string;
}

export interface CreateRecurringRuleInput {
  title: string;
  companyId: string;
  department: Department;
  category: string;
  briefing: string;
  assignedToId: string;
  reviewerId?: string;
  priority: TaskPriority;
  frequency: RecurrenceFrequency;
  nextDueDate: string;
  estimatedHours: number;
  workflowTemplateId?: string;
  requiresFinalApproval: boolean;
}

interface StoreContextValue {
  state: AppState;
  currentUser: Employee;
  authUser: User | null;
  authReady: boolean;
  authError: string | null;
  isLiveMode: boolean;
  isDemoMode: boolean;
  workspaceNeedsSetup: boolean;
  workspaceLoading: boolean;
  currentMemberStatus: 'loading' | AccessStatus;
  myRequestNote: string;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  showToast: (toast: Omit<ToastMessage, 'id'>) => void;
  // Auth actions
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  initializeWorkspace: (includeSampleTasks: boolean) => Promise<void>;
  updateMyAccessRequestNote: (note: string) => Promise<void>;
  // Google Calendar auto-sync state & actions (OAuth token strictly in memory)
  calendarConnected: boolean;
  calendarAutoSync: boolean;
  calendarSyncScope: CalendarSyncScope;
  calendarSyncing: boolean;
  calendarLastSyncedAt: string | null;
  calendarNeedsReconnect: boolean;
  enableCalendarAutoSync: (scope: CalendarSyncScope, runInitialSync?: boolean) => Promise<boolean>;
  disableCalendarAutoSync: () => void;
  setCalendarSyncScope: (scope: CalendarSyncScope) => void;
  reconnectGoogleCalendar: () => Promise<boolean>;
  markCalendarSynced: (isoTime?: string) => void;
  notifyCalendarConnected: () => void;
  // Helpers
  getEmployee: (id?: string) => Employee | undefined;
  getCompany: (id?: string) => Company | undefined;
  // Task actions
  createTask: (input: CreateTaskInput) => Task;
  updateTask: (taskId: string, patch: Partial<Task>, reason?: string) => void;
  moveTaskStatus: (taskId: string, newStatus: TaskStatus) => boolean;
  handoverTask: (taskId: string, payload: HandoverPayload) => void;
  reviewTask: (taskId: string, decision: 'approved' | 'changes_requested', comment: string, stageName?: string) => void;
  bulkApproveTasks: (taskIds: string[], comment?: string) => number;
  bulkRequestChangesTasks: (taskIds: string[], comment?: string) => number;
  nudgeTaskReviewer: (taskId: string) => void;
  escalateOverdueApprovals: (opts?: { silent?: boolean }) => number;
  archiveTask: (taskId: string) => void;
  restoreTask: (taskId: string) => void;
  duplicateTask: (taskId: string) => Task | undefined;
  saveTaskAsTemplate: (taskId: string, name: string) => void;
  deleteTaskTemplate: (templateId: string) => void;
  toggleTaskBlocker: (taskId: string, isBlocked: boolean, note?: string) => void;
  // Subtask actions
  addSubtask: (taskId: string, title: string, assigneeId: string, deadline: string) => void;
  updateSubtask: (taskId: string, subtaskId: string, patch: Partial<Pick<Subtask, 'title' | 'assigneeId' | 'deadline'>>) => void;
  updateSubtaskStatus: (taskId: string, subtaskId: string, status: TaskStatus) => void;
  deleteSubtask: (taskId: string, subtaskId: string) => void;
  addSubtaskComment: (taskId: string, subtaskId: string, content: string) => void;
  // Comments & attachments
  addComment: (
    taskId: string,
    content: string,
    type: TaskComment['type'],
    mentions: string[],
    parentCommentId?: string,
    attachment?: { label: string; url: string; type: 'file' | 'link' }
  ) => void;
  togglePinComment: (taskId: string, commentId: string) => void;
  markCommentsRead: (taskId: string) => void;
  bulkUpdateTasks: (
    taskIds: string[],
    patch: { status?: TaskStatus; priority?: TaskPriority; assignedToId?: string; archived?: boolean }
  ) => number;
  saveFilterView: (name: string, filters: TaskFilters, shared?: boolean) => void;
  deleteFilterView: (viewId: string) => void;
  addAttachment: (taskId: string, label: string, url: string, type: 'file' | 'link') => void;
  // Workflow template actions
  createWorkflowTemplate: (name: string, description: string, category: string, stages: WorkflowStage[]) => void;
  updateWorkflowTemplate: (templateId: string, patch: Partial<Omit<WorkflowTemplate, 'id'>>) => void;
  deleteWorkflowTemplate: (templateId: string) => void;
  // Recurring rules
  createRecurringRule: (input: CreateRecurringRuleInput) => void;
  updateRecurringRule: (ruleId: string, patch: Partial<RecurringRule>) => void;
  deleteRecurringRule: (ruleId: string) => void;
  generateDueRecurringTasks: () => number;
  // Time tracking
  startTimer: (taskId: string) => void;
  pauseTimer: () => void;
  resumeTimer: () => void;
  submitTimerWork: (taskId: string, note?: string, submitForReview?: boolean) => void;
  logManualTime: (taskId: string, minutes: number, note?: string) => void;
  // Admin actions
  addCompany: (name: string, shortCode: string, color: string, sector: string) => void;
  renameCompany: (companyId: string, name: string, sector?: string) => void;
  toggleArchiveCompany: (companyId: string) => void;
  addEmployee: (name: string, email: string, role: UserRole, department: Department, companyIds: string[]) => void;
  updateEmployee: (employeeId: string, patch: Partial<Employee>) => void;
  approveMemberRequest: (memberId: string, role: UserRole, department: Department, companyIds: string[]) => void;
  rejectMemberRequest: (memberId: string) => void;
  removeMember: (memberId: string) => Promise<boolean>;
  addCategory: (category: string) => void;
  // Notifications & user
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  switchCurrentUser: (employeeId: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetDemoData: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadPersistedState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSeedState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.companies)) {
      return createInitialSeedState();
    }
    return {
      ...parsed,
      companies: sortCompanies(
        parsed.companies.map((c) => ({ ...c, name: normalizeCompanyName(c.name) }))
      ),
      employees: Array.isArray(parsed.employees)
        ? parsed.employees.map((e) => {
            const scoped = isScopedComplianceRole(e.role);
            return {
              ...e,
              accessStatus: e.accessStatus || 'approved',
              permissions: {
                ...e.permissions,
                canViewAllCompanies: scoped ? false : true,
              },
            };
          })
        : createInitialSeedState().employees,
      taskTemplates: Array.isArray(parsed.taskTemplates) ? parsed.taskTemplates : SEED_TASK_TEMPLATES,
      recurringRules: Array.isArray(parsed.recurringRules) ? parsed.recurringRules : createInitialSeedState().recurringRules,
      savedViews: Array.isArray(parsed.savedViews) ? parsed.savedViews : createInitialSeedState().savedViews,
      settings: {
        timezone: parsed.settings?.timezone || 'Asia/Kolkata',
        theme: parsed.settings?.theme || 'light',
        showLatestCommentInTable: parsed.settings?.showLatestCommentInTable ?? true,
        sidebarCollapsed: parsed.settings?.sidebarCollapsed ?? false,
        stalledApprovalHours: parsed.settings?.stalledApprovalHours ?? 2,
      },
    };
  } catch {
    return createInitialSeedState();
  }
}

function buildInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || 'U')).toUpperCase().slice(0, 2);
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadPersistedState());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Auth & live mode state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [workspaceNeedsSetup, setWorkspaceNeedsSetup] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [currentMemberStatus, setCurrentMemberStatus] = useState<'loading' | AccessStatus>('loading');
  const [myRequestNote, setMyRequestNote] = useState('');
  const [myMemberScope, setMyMemberScope] = useState<{ role: UserRole; companyIds: string[] } | null>(null);

  // Per-user Google Calendar auto-sync state (preferences only; OAuth token lives strictly in memory)
  const [calendarPrefs, setCalendarPrefs] = useState<CalendarPrefs>(() => loadCalendarPrefs());
  const [calendarConnected, setCalendarConnected] = useState<boolean>(() => Boolean(getCalendarAccessToken()));
  const [calendarSyncing, setCalendarSyncing] = useState(false);
  const [calendarNeedsReconnect, setCalendarNeedsReconnect] = useState(false);
  const lastSyncedSignaturesRef = useRef<Map<string, string>>(new Map());
  const snapshotsInitializedRef = useRef(false);
  const autoSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deskEnsuredRef = useRef(false);

  const channelRef = useRef<BroadcastChannel | null>(null);
  const skipBroadcastRef = useRef(false);

  const isLiveMode = Boolean(
    authUser &&
      authUser.emailVerified &&
      !isDemoMode &&
      !workspaceNeedsSetup &&
      currentMemberStatus === 'approved'
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [state.settings.theme]);

  // Persist non-sensitive Google Calendar auto-sync preference (never stores OAuth token)
  useEffect(() => {
    try {
      localStorage.setItem(GCAL_PREFS_KEY, JSON.stringify(calendarPrefs));
    } catch {
      // ignore quota errors
    }
  }, [calendarPrefs]);

  // Persist local demo state when not in live mode
  useEffect(() => {
    if (isLiveMode) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (!skipBroadcastRef.current && channelRef.current) {
        channelRef.current.postMessage({ type: 'STATE_SYNC', timestamp: Date.now() });
      }
      skipBroadcastRef.current = false;
    } catch {
      // ignore quota errors
    }
  }, [state, isLiveMode]);

  // Multi-tab sync for demo mode
  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        if (event.data?.type === 'STATE_SYNC' && !isLiveMode) {
          skipBroadcastRef.current = true;
          setState(loadPersistedState());
        }
      };
    }
    return () => {
      channelRef.current?.close();
    };
  }, [isLiveMode]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthError(null);
      if (!user) {
        clearCalendarAccessToken();
        setWorkspaceNeedsSetup(false);
        setWorkspaceLoading(false);
        setCurrentMemberStatus('loading');
        setMyRequestNote('');
        setMyMemberScope(null);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setAuthError('Please use a verified Google account to access the NorthSync workspace.');
        setAuthReady(true);
        return;
      }

      setIsDemoMode(false);
      setWorkspaceLoading(true);
      setCurrentMemberStatus('loading');
      try {
        // Save private PII doc strictly scoped to owning user
        const privPath = `users/${user.uid}/private/info`;
        const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'info')).catch((e) => {
          handleFirestoreError(e, OperationType.GET, privPath);
        });
        if (!privSnap || !privSnap.exists()) {
          await setDoc(doc(db, 'users', user.uid, 'private', 'info'), {
            uid: user.uid,
            email: (user.email || '').slice(0, 200),
            timezone: 'Asia/Kolkata',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((e) => {
            handleFirestoreError(e, OperationType.CREATE, privPath);
          });
        }

        // Bootstrap admin marker for runtime admin email
        const isDir = user.email === BOOTSTRAPPED_ADMIN_EMAIL;
        if (isDir) {
          const adminPath = `admins/${user.uid}`;
          const adminSnap = await getDoc(doc(db, 'admins', user.uid)).catch(() => null);
          if (!adminSnap || !adminSnap.exists()) {
            await setDoc(doc(db, 'admins', user.uid), {
              uid: user.uid,
              createdAt: serverTimestamp(),
            }).catch((e) => {
              handleFirestoreError(e, OperationType.CREATE, adminPath);
            });
          }
        }

        // Check own member profile first (works even for pending users without workspace read access)
        const memberRef = doc(db, 'workspaces', WORKSPACE_ID, 'members', user.uid);
        const mSnap = await getDoc(memberRef).catch(() => null);

        if (isDir) {
          const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
          const wsSnap = await getDoc(wsRef).catch(() => null);
          if (!wsSnap || !wsSnap.exists()) {
            setWorkspaceNeedsSetup(true);
            setCurrentMemberStatus('approved');
          } else {
            if (!mSnap || !mSnap.exists()) {
              await setDoc(memberRef, {
                id: user.uid,
                authUid: user.uid,
                name: (user.displayName || 'Vishal Prajapati').slice(0, 100),
                role: 'Director',
                department: 'Leadership',
                initials: buildInitials(user.displayName || 'Vishal Prajapati'),
                avatarBg: '#EAE6FD',
                avatarText: '#4F3BB8',
                companyIds: SEED_COMPANIES.map((c) => c.id),
                canApproveFinal: true,
                canManageUsers: true,
                canManageCompanies: true,
                canViewAllCompanies: true,
                accessStatus: 'approved',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              }).catch((e) =>
                handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/members/${user.uid}`)
              );
            }
            setMyMemberScope({
              role: (mSnap?.data()?.role || 'Director') as UserRole,
              companyIds: Array.isArray(mSnap?.data()?.companyIds)
                ? mSnap.data()?.companyIds
                : SEED_COMPANIES.map((c) => c.id),
            });
            setWorkspaceNeedsSetup(false);
            setCurrentMemberStatus('approved');
          }
        } else if (mSnap && mSnap.exists()) {
          const md = mSnap.data();
          const status = (md.accessStatus || 'approved') as AccessStatus;
          setCurrentMemberStatus(status);
          setMyRequestNote(typeof md.requestNote === 'string' ? md.requestNote : '');
          setMyMemberScope({
            role: (md.role || 'Operations Associate') as UserRole,
            companyIds: Array.isArray(md.companyIds) ? md.companyIds : [],
          });
          setWorkspaceNeedsSetup(false);
        } else {
          // Place new verified sign-in into the Access Lounge waiting list
          const requestedAt = new Date().toISOString();
          await setDoc(memberRef, {
            id: user.uid,
            authUid: user.uid,
            name: (user.displayName || user.email?.split('@')[0] || 'Team Member').slice(0, 100),
            role: 'Operations Associate',
            department: 'Operations',
            initials: buildInitials(user.displayName || user.email || 'TM'),
            avatarBg: '#EAE6FD',
            avatarText: '#4F3BB8',
            companyIds: [],
            canApproveFinal: false,
            canManageUsers: false,
            canManageCompanies: false,
            canViewAllCompanies: false,
            accessStatus: 'pending',
            requestNote: '',
            requestedAt,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((e) =>
            handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/members/${user.uid}`)
          );
          setMyRequestNote('');
          setMyMemberScope({ role: 'Operations Associate', companyIds: [] });
          setWorkspaceNeedsSetup(false);
          setCurrentMemberStatus('pending');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setAuthError(msg);
      } finally {
        setWorkspaceLoading(false);
        setAuthReady(true);
      }
    });

    return unsub;
  }, []);

  // Listen to own member document in real time so pending users unlock the instant a manager approves them
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified || isDemoMode || workspaceNeedsSetup) return;
    const memberRef = doc(db, 'workspaces', WORKSPACE_ID, 'members', authUser.uid);
    const unsub = onSnapshot(
      memberRef,
      (snap) => {
        const isDir = authUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
        if (!snap.exists()) {
          if (!isDir) {
            setCurrentMemberStatus('rejected');
            setMyMemberScope(null);
          }
          return;
        }
        const d = snap.data();
        const status: AccessStatus = isDir ? 'approved' : ((d.accessStatus || 'approved') as AccessStatus);
        setCurrentMemberStatus(status);
        setMyRequestNote(typeof d.requestNote === 'string' ? d.requestNote : '');
        setMyMemberScope({
          role: (d.role || 'Operations Associate') as UserRole,
          companyIds: Array.isArray(d.companyIds) ? d.companyIds : [],
        });
      },
      () => {
        // Ignore transient errors while workspace setup completes
      }
    );
    return unsub;
  }, [authReady, authUser, isDemoMode, workspaceNeedsSetup]);

  // Live Firestore subscriptions when authenticated, approved & workspace ready
  useEffect(() => {
    if (
      !authReady ||
      !authUser ||
      !authUser.emailVerified ||
      isDemoMode ||
      workspaceNeedsSetup ||
      currentMemberStatus !== 'approved'
    ) {
      return;
    }

    const basePath = `workspaces/${WORKSPACE_ID}`;
    const unsubs: Array<() => void> = [];
    const scopedRole = myMemberScope ? isScopedComplianceRole(myMemberScope.role) : false;
    const scopedCompanyIds = scopedRole ? (myMemberScope?.companyIds || []).slice(0, 30) : [];

    // 1. Workspace doc
    unsubs.push(
      onSnapshot(
        doc(db, 'workspaces', WORKSPACE_ID),
        (snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          setState((prev) => ({
            ...prev,
            categories: Array.isArray(d.categories) ? d.categories : prev.categories,
            settings: {
              ...prev.settings,
              timezone: typeof d.timezone === 'string' ? d.timezone : prev.settings.timezone,
              stalledApprovalHours: typeof d.stalledApprovalHours === 'number' ? d.stalledApprovalHours : prev.settings.stalledApprovalHours,
            },
          }));
        },
        (err) => handleFirestoreError(err, OperationType.GET, basePath)
      )
    );

    // 2. Members
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'members'), limit(100)),
        (snap) => {
          const employees: Employee[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: x.name || 'Team Member',
              email: x.authUid === authUser.uid ? authUser.email || '' : '',
              role: (x.role || 'Operations Associate') as UserRole,
              department: (x.department || 'Operations') as Department,
              initials: x.initials || buildInitials(x.name || 'TM'),
              avatarBg: x.avatarBg || '#EAE6FD',
              avatarText: x.avatarText || '#4F3BB8',
              companyIds: Array.isArray(x.companyIds) ? x.companyIds : [],
              permissions: {
                canApproveFinal: Boolean(x.canApproveFinal),
                canManageUsers: Boolean(x.canManageUsers),
                canManageCompanies: Boolean(x.canManageCompanies),
                canViewAllCompanies: Boolean(x.canViewAllCompanies),
              },
              weeklyCapacityHours: typeof x.weeklyCapacityHours === 'number' ? x.weeklyCapacityHours : 40,
              accessStatus: (x.accessStatus || 'approved') as AccessStatus,
              requestNote: typeof x.requestNote === 'string' ? x.requestNote : undefined,
              requestedAt: typeof x.requestedAt === 'string' ? x.requestedAt : undefined,
              approvedById: typeof x.approvedById === 'string' ? x.approvedById : undefined,
            };
          });
          if (employees.length > 0) {
            setState((prev) => ({
              ...prev,
              employees,
              currentUserId: employees.some((e) => e.id === authUser.uid) ? authUser.uid : employees[0].id,
            }));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/members`)
      )
    );

    // 3. Companies
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'companies'), limit(50)),
        (snap) => {
          const companies: Company[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: normalizeCompanyName(x.name),
              shortCode: x.shortCode,
              color: x.color || '#7661E2',
              softBg: x.softBg || '#F4F2FE',
              sector: x.sector || '',
              archived: Boolean(x.archived),
              createdAt: toIsoString(x.createdAt),
            };
          });
          setState((prev) => ({ ...prev, companies: sortCompanies(companies) }));

          // Ensure "NorthSync Desk" exists in existing live workspaces for non-company/general tasks
          if (
            !deskEnsuredRef.current &&
            authUser?.email === BOOTSTRAPPED_ADMIN_EMAIL &&
            !companies.some((c) => c.id === 'comp-northsync-desk' || c.shortCode === 'DESK')
          ) {
            deskEnsuredRef.current = true;
            setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'companies', 'comp-northsync-desk'), {
              name: 'NorthSync Desk',
              shortCode: 'DESK',
              color: '#475569',
              softBg: '#F1F5F9',
              sector: 'General & Cross-Team Tasks',
              archived: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch((err) => handleFirestoreError(err, OperationType.WRITE, `${basePath}/companies/comp-northsync-desk`));
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/companies`)
      )
    );

    // 4. Workflows
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'workflows'), limit(40)),
        (snap) => {
          const workflowTemplates: WorkflowTemplate[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: x.name,
              description: x.description || '',
              category: x.category || 'General Tasks',
              stages: Array.isArray(x.stages) ? x.stages : [],
            };
          });
          setState((prev) => ({ ...prev, workflowTemplates }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/workflows`)
      )
    );

    // 4b. Reusable Task Templates
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'taskTemplates'), limit(50)),
        (snap) => {
          const taskTemplates: TaskTemplate[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              name: x.name,
              title: x.title,
              companyId: x.companyId,
              department: x.department,
              category: x.category,
              briefing: x.briefing || '',
              priority: x.priority || 'medium',
              estimatedHours: Number(x.estimatedHours) || 2,
              workflowTemplateId: x.workflowTemplateId,
              requiresFinalApproval: Boolean(x.requiresFinalApproval),
              subtasks: Array.isArray(x.subtasks) ? x.subtasks : [],
              createdAt: toIsoString(x.createdAt),
            };
          });
          setState((prev) => ({ ...prev, taskTemplates }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/taskTemplates`)
      )
    );

    // 5. Recurring Rules
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'recurringRules'), limit(100)),
        (snap) => {
          const recurringRules: RecurringRule[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              title: x.title,
              companyId: x.companyId,
              department: x.department,
              category: x.category,
              briefing: x.briefing || '',
              assignedToId: x.assignedToId,
              reviewerId: x.reviewerId,
              priority: x.priority,
              frequency: x.frequency,
              nextDueDate: x.nextDueDate,
              estimatedHours: Number(x.estimatedHours) || 2,
              workflowTemplateId: x.workflowTemplateId,
              requiresFinalApproval: Boolean(x.requiresFinalApproval),
              active: Boolean(x.active),
              lastGeneratedAt: x.lastGeneratedAt,
              createdById: x.createdByUid,
              createdAt: toIsoString(x.createdAt),
            };
          });
          setState((prev) => ({ ...prev, recurringRules }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/recurringRules`)
      )
    );

    // 6. Tasks (strictly company-scoped for CA/CS users)
    if (scopedRole && scopedCompanyIds.length === 0) {
      setState((prev) => ({ ...prev, tasks: [] }));
    } else {
      const tasksQuery = scopedRole
        ? query(
            collection(db, 'workspaces', WORKSPACE_ID, 'tasks'),
            where('companyId', 'in', scopedCompanyIds),
            limit(150)
          )
        : query(collection(db, 'workspaces', WORKSPACE_ID, 'tasks'), orderBy('updatedAt', 'desc'), limit(150));

      unsubs.push(
        onSnapshot(
          tasksQuery,
          (snap) => {
            const tasks: Task[] = snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  code: x.code,
                  title: x.title,
                  companyId: x.companyId,
                  department: x.department,
                  category: x.category,
                  briefing: x.briefing || '',
                  requestedById: x.requestedById || x.createdById || x.createdByUid,
                  assignedToId: x.assignedToId,
                  previousAssigneeIds: Array.isArray(x.previousAssigneeIds) ? x.previousAssigneeIds : [],
                  reviewerId: x.reviewerId,
                  nextAssigneeId: x.nextAssigneeId,
                  createdById: x.createdById || x.createdByUid,
                  createdAt: toIsoString(x.createdAt),
                  updatedAt: toIsoString(x.updatedAt),
                  stageEnteredAt: x.stageEnteredAt || toIsoString(x.updatedAt),
                  priority: x.priority || 'medium',
                  startDate: x.startDate || x.deadline,
                  deadline: x.deadline,
                  scheduledHour: x.scheduledHour,
                  durationHours: x.durationHours,
                  estimatedHours: Number(x.estimatedHours) || 0,
                  actualHours: Number(x.actualHours) || 0,
                  status: x.status || 'pending',
                  workflowTemplateId: x.workflowTemplateId,
                  currentStageIndex: x.currentStageIndex ?? 0,
                  requiresFinalApproval: Boolean(x.requiresFinalApproval),
                  approvalStatus: x.approvalStatus || 'none',
                  materiallyChangedSinceApproval: Boolean(x.materiallyChangedSinceApproval),
                  approvalHistory: Array.isArray(x.approvalHistory) ? x.approvalHistory : [],
                  subtasks: Array.isArray(x.subtasks) ? x.subtasks : [],
                  attachments: Array.isArray(x.attachments) ? x.attachments : [],
                  comments: Array.isArray(x.comments) ? x.comments : [],
                  socialMedia: x.socialMedia,
                  isBlocked: Boolean(x.isBlocked),
                  blockerNote: x.blockerNote,
                  dependsOnTaskIds: Array.isArray(x.dependsOnTaskIds) ? x.dependsOnTaskIds : [],
                  completedAt: x.completedAt,
                  archived: Boolean(x.archived),
                  archivedAt: x.archivedAt,
                };
              })
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
            setState((prev) => ({ ...prev, tasks }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/tasks`)
        )
      );
    }

    // 7. Activities (strictly company-scoped for CA/CS users)
    if (scopedRole && scopedCompanyIds.length === 0) {
      setState((prev) => ({ ...prev, activities: [] }));
    } else {
      const activitiesQuery = scopedRole
        ? query(
            collection(db, 'workspaces', WORKSPACE_ID, 'activities'),
            where('companyId', 'in', scopedCompanyIds),
            limit(200)
          )
        : query(collection(db, 'workspaces', WORKSPACE_ID, 'activities'), orderBy('timestamp', 'desc'), limit(200));

      unsubs.push(
        onSnapshot(
          activitiesQuery,
          (snap) => {
            const activities: ActivityEvent[] = snap.docs
              .map((d) => {
                const x = d.data();
                return {
                  id: d.id,
                  taskId: x.taskId,
                  taskCode: x.taskCode,
                  taskTitle: x.taskTitle,
                  companyId: x.companyId,
                  department: x.department,
                  actorId: x.actorId,
                  action: x.action,
                  summary: x.summary,
                  previousValue: x.previousValue,
                  newValue: x.newValue,
                  comment: x.comment,
                  timestamp: toIsoString(x.timestamp),
                };
              })
              .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
            setState((prev) => ({ ...prev, activities }));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/activities`)
        )
      );
    }

    // 8. Notifications
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'notifications'), orderBy('createdAt', 'desc'), limit(100)),
        (snap) => {
          const notifications: NotificationItem[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              recipientId: x.recipientId,
              type: x.type,
              title: x.title,
              message: x.message,
              taskId: x.taskId,
              taskCode: x.taskCode,
              read: Boolean(x.read),
              createdAt: toIsoString(x.createdAt),
            };
          });
          setState((prev) => ({ ...prev, notifications }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/notifications`)
      )
    );

    // 9. Time entries
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'timeEntries'), orderBy('createdAt', 'desc'), limit(120)),
        (snap) => {
          const timeEntries: TimeEntry[] = snap.docs.map((d) => {
            const x = d.data();
            return {
              id: d.id,
              taskId: x.taskId,
              employeeId: x.employeeId,
              minutes: Number(x.minutes) || 0,
              note: x.note,
              startedAt: x.startedAt || toIsoString(x.createdAt),
              endedAt: x.endedAt || toIsoString(x.createdAt),
              source: x.source || 'manual',
            };
          });
          setState((prev) => ({ ...prev, timeEntries }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/timeEntries`)
      )
    );

    // 10. Saved Filter Views
    unsubs.push(
      onSnapshot(
        query(collection(db, 'workspaces', WORKSPACE_ID, 'savedViews'), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          const savedViews: SavedFilterView[] = snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                name: x.name || 'Saved View',
                filters: (x.filters && typeof x.filters === 'object' ? x.filters : {}) as Partial<TaskFilters>,
                shared: Boolean(x.shared),
                createdById: x.createdById || x.createdByUid || '',
                createdAt: toIsoString(x.createdAt),
              };
            })
            .filter((v) => v.shared || v.createdById === authUser.uid);
          setState((prev) => ({ ...prev, savedViews }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `${basePath}/savedViews`)
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [
    authReady,
    authUser,
    isDemoMode,
    workspaceNeedsSetup,
    currentMemberStatus,
    myMemberScope?.role,
    myMemberScope?.companyIds.join(','),
  ]);

  // Helper to persist Firestore docs cleanly without crashing UI
  const writeActivityFs = useCallback(
    async (ev: ActivityEvent) => {
      if (!isLiveMode || !authUser) return;
      const path = `workspaces/${WORKSPACE_ID}/activities/${ev.id}`;
      await setDoc(
        doc(db, 'workspaces', WORKSPACE_ID, 'activities', ev.id),
        stripUndefined({
          taskId: ev.taskId,
          taskCode: ev.taskCode.slice(0, 24),
          taskTitle: ev.taskTitle.slice(0, 200),
          companyId: ev.companyId,
          department: ev.department.slice(0, 60),
          actorId: ev.actorId,
          actorUid: authUser.uid,
          action: ev.action.slice(0, 48),
          summary: ev.summary.slice(0, 500),
          previousValue: ev.previousValue?.slice(0, 200),
          newValue: ev.newValue?.slice(0, 200),
          comment: ev.comment?.slice(0, 1000),
          timestamp: serverTimestamp(),
        })
      ).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    },
    [isLiveMode, authUser]
  );

  const writeNotificationFs = useCallback(
    async (n: NotificationItem) => {
      if (!isLiveMode || !authUser) return;
      const path = `workspaces/${WORKSPACE_ID}/notifications/${n.id}`;
      await setDoc(
        doc(db, 'workspaces', WORKSPACE_ID, 'notifications', n.id),
        stripUndefined({
          recipientId: n.recipientId,
          type: n.type.slice(0, 40),
          title: n.title.slice(0, 160),
          message: n.message.slice(0, 500),
          taskId: n.taskId,
          taskCode: n.taskCode?.slice(0, 24),
          read: n.read,
          createdByUid: authUser.uid,
          createdAt: serverTimestamp(),
        })
      ).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    },
    [isLiveMode, authUser]
  );

  const serializeTaskForFs = useCallback(
    (task: Task, isCreate: boolean, createdByUid: string) => {
      const payload = stripUndefined({
        id: task.id,
        code: task.code.slice(0, 24),
        title: task.title.slice(0, 200),
        companyId: task.companyId,
        department: task.department.slice(0, 60),
        category: task.category.slice(0, 60),
        briefing: (task.briefing || '').slice(0, 4000),
        requestedById: task.requestedById,
        assignedToId: task.assignedToId,
        previousAssigneeIds: task.previousAssigneeIds.slice(0, 25),
        reviewerId: task.reviewerId,
        nextAssigneeId: task.nextAssigneeId,
        createdById: task.createdById,
        createdByUid,
        stageEnteredAt: task.stageEnteredAt,
        priority: task.priority,
        startDate: task.startDate,
        deadline: task.deadline,
        scheduledHour: task.scheduledHour,
        durationHours: task.durationHours,
        estimatedHours: task.estimatedHours,
        actualHours: task.actualHours,
        status: task.status,
        workflowTemplateId: task.workflowTemplateId,
        currentStageIndex: task.currentStageIndex ?? 0,
        requiresFinalApproval: task.requiresFinalApproval,
        approvalStatus: task.approvalStatus,
        materiallyChangedSinceApproval: Boolean(task.materiallyChangedSinceApproval),
        approvalHistory: task.approvalHistory.slice(0, 25),
        subtasks: task.subtasks.slice(0, 30),
        attachments: task.attachments.slice(0, 20),
        comments: task.comments.slice(0, 50),
        socialMedia: task.socialMedia,
        isBlocked: Boolean(task.isBlocked),
        blockerNote: task.blockerNote?.slice(0, 500),
        dependsOnTaskIds: task.dependsOnTaskIds?.slice(0, 20),
        completedAt: task.completedAt,
        archived: task.archived ? true : undefined,
        archivedAt: task.archivedAt,
        updatedAt: serverTimestamp(),
      });
      if (isCreate) {
        payload.createdAt = serverTimestamp();
      }
      return payload;
    },
    []
  );

  // Auth actions
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        setCalendarAccessToken(cred.accessToken);
        setCalendarConnected(true);
        setCalendarNeedsReconnect(false);
      }
      setIsDemoMode(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    clearCalendarAccessToken();
    setCalendarConnected(false);
    setCalendarNeedsReconnect(false);
    snapshotsInitializedRef.current = false;
    lastSyncedSignaturesRef.current.clear();
    await signOut(auth);
    setIsDemoMode(false);
    setWorkspaceNeedsSetup(false);
    setCurrentMemberStatus('loading');
    setMyRequestNote('');
    setMyMemberScope(null);
  }, []);

  const markCalendarSynced = useCallback((isoTime?: string) => {
    const ts = isoTime || new Date().toISOString();
    setCalendarPrefs((prev) => ({ ...prev, lastSyncedAt: ts }));
  }, []);

  const notifyCalendarConnected = useCallback(() => {
    const ok = Boolean(getCalendarAccessToken());
    setCalendarConnected(ok);
    if (ok) setCalendarNeedsReconnect(false);
  }, []);

  const setCalendarSyncScope = useCallback((scope: CalendarSyncScope) => {
    setCalendarPrefs((prev) => ({ ...prev, scope }));
    snapshotsInitializedRef.current = false;
  }, []);

  const disableCalendarAutoSync = useCallback(() => {
    setCalendarPrefs((prev) => ({ ...prev, autoSync: false }));
    snapshotsInitializedRef.current = false;
    showToast({ title: 'Google Calendar auto-sync paused', variant: 'info' });
  }, [showToast]);

  const reconnectGoogleCalendar = useCallback(async (): Promise<boolean> => {
    try {
      await connectGoogleCalendar();
      setCalendarConnected(true);
      setCalendarNeedsReconnect(false);
      showToast({ title: 'Google Calendar reconnected', description: 'Automatic deadline sync is active.', variant: 'success' });
      return true;
    } catch (err) {
      showToast({
        title: 'Could not reconnect Google Calendar',
        description: err instanceof Error ? err.message : 'Popup was closed or cancelled.',
        variant: 'warning',
      });
      return false;
    }
  }, [showToast]);

  const enableCalendarAutoSync = useCallback(
    async (scope: CalendarSyncScope, runInitialSync = true): Promise<boolean> => {
      if (isDemoMode) {
        showToast({
          title: 'Sign in with Google to enable auto-sync',
          description: 'Automatic Calendar sync requires a live Google account.',
          variant: 'warning',
        });
        return false;
      }

      let token = getCalendarAccessToken();
      if (!token) {
        try {
          token = await connectGoogleCalendar();
        } catch (err) {
          showToast({
            title: 'Google Calendar permission cancelled',
            description: err instanceof Error ? err.message : undefined,
            variant: 'warning',
          });
          return false;
        }
      }

      setCalendarConnected(true);
      setCalendarNeedsReconnect(false);
      setCalendarPrefs((prev) => ({ ...prev, autoSync: true, scope }));

      const curEmp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
      const eligibleAll = curEmp ? filterAccessibleTasks(state.tasks, curEmp) : state.tasks;
      const inScope = eligibleAll.filter(
        (t) => !t.archived && Boolean(t.deadline || t.startDate) && (scope === 'all_accessible' || t.assignedToId === state.currentUserId)
      );

      // Seed snapshot map so we don't double-sync unchanged tasks immediately after enabling
      const nextMap = new Map<string, string>();
      eligibleAll.forEach((t) => nextMap.set(t.id, taskCalendarSignature(t)));
      lastSyncedSignaturesRef.current = nextMap;
      snapshotsInitializedRef.current = true;

      if (runInitialSync && inScope.length > 0 && token) {
        setCalendarSyncing(true);
        try {
          const res = await syncTasksToGoogleCalendar(token, inScope, state.companies, state.settings.timezone);
          const nowIso = new Date().toISOString();
          setCalendarPrefs((prev) => ({ ...prev, lastSyncedAt: nowIso }));
          showToast({
            title: 'Auto-sync enabled',
            description: `${res.created} added, ${res.updated} updated. Future deadline edits will sync automatically.`,
            variant: 'success',
          });
        } catch (err) {
          if (err instanceof CalendarAuthError) {
            clearCalendarAccessToken();
            setCalendarConnected(false);
            setCalendarNeedsReconnect(true);
            showToast({ title: 'Google Calendar session expired', description: 'Please reconnect to resume auto-sync.', variant: 'warning' });
          } else {
            showToast({
              title: 'Auto-sync enabled with sync warning',
              description: err instanceof Error ? err.message : 'Some tasks could not sync yet.',
              variant: 'warning',
            });
          }
        } finally {
          setCalendarSyncing(false);
        }
      } else {
        showToast({
          title: 'Google Calendar auto-sync enabled',
          description: 'New and updated deadlines will sync automatically during this session.',
          variant: 'success',
        });
      }
      return true;
    },
    [isDemoMode, state.employees, state.currentUserId, state.tasks, state.companies, state.settings.timezone, showToast]
  );

  // Automatic debounced Google Calendar sync when user opted in & has live in-memory token
  useEffect(() => {
    if (!calendarPrefs.autoSync || !calendarConnected || !isLiveMode || isDemoMode) {
      return;
    }
    const token = getCalendarAccessToken();
    if (!token) {
      setCalendarConnected(false);
      setCalendarNeedsReconnect(true);
      return;
    }

    const curEmp = state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
    if (!curEmp) return;

    const accessible = filterAccessibleTasks(state.tasks, curEmp);
    if (!snapshotsInitializedRef.current) {
      const seedMap = new Map<string, string>();
      accessible.forEach((t) => seedMap.set(t.id, taskCalendarSignature(t)));
      lastSyncedSignaturesRef.current = seedMap;
      snapshotsInitializedRef.current = true;
      return;
    }

    const prevMap = lastSyncedSignaturesRef.current;
    const toUpsert: Task[] = [];
    const toDelete: Task[] = [];
    const nextMap = new Map<string, string>();

    for (const task of accessible) {
      const sig = taskCalendarSignature(task);
      nextMap.set(task.id, sig);
      const prevSig = prevMap.get(task.id);
      if (prevSig === sig) continue;

      const matchesScope =
        calendarPrefs.scope === 'all_accessible' || task.assignedToId === curEmp.id;
      if (!matchesScope) continue;

      if (task.archived) {
        if (prevSig) toDelete.push(task);
      } else if (task.deadline || task.startDate) {
        toUpsert.push(task);
      }
    }

    lastSyncedSignaturesRef.current = nextMap;
    if (toUpsert.length === 0 && toDelete.length === 0) return;

    if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
    autoSyncTimerRef.current = setTimeout(async () => {
      const liveToken = getCalendarAccessToken();
      if (!liveToken) {
        setCalendarConnected(false);
        setCalendarNeedsReconnect(true);
        return;
      }

      setCalendarSyncing(true);
      let touched = 0;
      try {
        for (const task of toUpsert.slice(0, 12)) {
          await upsertTaskToGoogleCalendar(liveToken, task, state.companies, state.settings.timezone);
          touched += 1;
        }
        for (const task of toDelete.slice(0, 12)) {
          const deleted = await deleteTaskFromGoogleCalendar(liveToken, task.id);
          if (deleted) touched += 1;
        }
        if (touched > 0) {
          setCalendarPrefs((prev) => ({ ...prev, lastSyncedAt: new Date().toISOString() }));
          const label =
            toUpsert.length === 1 && toDelete.length === 0
              ? `Synced ${toUpsert[0].code} to Google Calendar`
              : toDelete.length === 1 && toUpsert.length === 0
                ? `Removed archived ${toDelete[0].code} from Google Calendar`
                : `Auto-synced ${touched} task${touched === 1 ? '' : 's'} to Google Calendar`;
          showToast({ title: label, variant: 'info' });
        }
      } catch (err) {
        if (err instanceof CalendarAuthError) {
          clearCalendarAccessToken();
          setCalendarConnected(false);
          setCalendarNeedsReconnect(true);
          showToast({
            title: 'Google Calendar session expired',
            description: 'Click Reconnect Calendar to resume automatic sync.',
            variant: 'warning',
          });
        }
      } finally {
        setCalendarSyncing(false);
      }
    }, 650);

    return () => {
      if (autoSyncTimerRef.current) clearTimeout(autoSyncTimerRef.current);
    };
  }, [
    state.tasks,
    state.companies,
    state.settings.timezone,
    state.employees,
    state.currentUserId,
    calendarPrefs.autoSync,
    calendarPrefs.scope,
    calendarConnected,
    isLiveMode,
    isDemoMode,
    showToast,
  ]);

  const updateMyAccessRequestNote = useCallback(
    async (note: string) => {
      const trimmed = note.trim().slice(0, 280);
      setMyRequestNote(trimmed);
      if (authUser && !isDemoMode) {
        await updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', authUser.uid), {
          requestNote: trimmed,
          updatedAt: serverTimestamp(),
        }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/members/${authUser.uid}`)
        );
      }
    },
    [authUser, isDemoMode]
  );

  const enterDemoMode = useCallback(() => {
    setIsDemoMode(true);
    setState(loadPersistedState());
  }, []);

  const exitDemoMode = useCallback(() => {
    setIsDemoMode(false);
  }, []);

  // Explicit one-time workspace bootstrap in Firestore (never on mount!)
  const initializeWorkspace = useCallback(
    async (includeSampleTasks: boolean) => {
      if (!authUser) return;
      setWorkspaceLoading(true);
      try {
        const batch = writeBatch(db);
        const wsRef = doc(db, 'workspaces', WORKSPACE_ID);
        batch.set(wsRef, {
          name: 'NorthSync — Master Tracker',
          ownerId: authUser.uid,
          categories: SEED_CATEGORIES,
          timezone: 'Asia/Kolkata',
          stalledApprovalHours: 2,
          seeded: includeSampleTasks,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Current Director member doc
        const myName = authUser.displayName || 'Vishal Prajapati';
        batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'members', authUser.uid), {
          id: authUser.uid,
          authUid: authUser.uid,
          name: myName.slice(0, 100),
          role: 'Director',
          department: 'Leadership',
          initials: buildInitials(myName),
          avatarBg: '#EAE6FD',
          avatarText: '#4F3BB8',
          companyIds: SEED_COMPANIES.map((c) => c.id),
          canApproveFinal: true,
          canManageUsers: true,
          canManageCompanies: true,
          canViewAllCompanies: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Seed the 6 Norfolk companies
        SEED_COMPANIES.forEach((c) => {
          batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'companies', c.id), {
            name: c.name,
            shortCode: c.shortCode,
            color: c.color,
            softBg: c.softBg,
            sector: c.sector,
            archived: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // Seed the 4 workflow templates
        SEED_WORKFLOW_TEMPLATES.forEach((tpl) => {
          batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'workflows', tpl.id), {
            name: tpl.name,
            description: tpl.description,
            category: tpl.category,
            stages: tpl.stages,
            createdByUid: authUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // Optionally seed compact starter tasks + recurring rules (<= 10 docs total for quota efficiency)
        if (includeSampleTasks) {
          const seed = createInitialSeedState();
          seed.tasks.slice(0, 6).forEach((t) => {
            const mappedTask: Task = { ...t, assignedToId: t.assignedToId === 'emp-vishal' ? authUser.uid : t.assignedToId, requestedById: authUser.uid, createdById: authUser.uid };
            batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', t.id), serializeTaskForFs(mappedTask, true, authUser.uid));
          });
          seed.recurringRules.slice(0, 2).forEach((r) => {
            batch.set(doc(db, 'workspaces', WORKSPACE_ID, 'recurringRules', r.id), stripUndefined({
              title: r.title,
              companyId: r.companyId,
              department: r.department,
              category: r.category,
              briefing: r.briefing,
              assignedToId: authUser.uid,
              reviewerId: authUser.uid,
              priority: r.priority,
              frequency: r.frequency,
              nextDueDate: r.nextDueDate,
              estimatedHours: r.estimatedHours,
              workflowTemplateId: r.workflowTemplateId,
              requiresFinalApproval: r.requiresFinalApproval,
              active: r.active,
              createdByUid: authUser.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }));
          });
        }

        await batch.commit();
        setWorkspaceNeedsSetup(false);
        showToast({
          title: 'NorthSync workspace ready',
          description: includeSampleTasks
            ? 'All 6 companies, workflows, and starter records saved to Cloud Firestore.'
            : 'All 6 companies and default workflows created in Cloud Firestore.',
          variant: 'success',
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `workspaces/${WORKSPACE_ID}`);
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [authUser, serializeTaskForFs, showToast]
  );

  const currentUser = useMemo(() => {
    return state.employees.find((e) => e.id === state.currentUserId) || state.employees[0];
  }, [state.employees, state.currentUserId]);

  const getEmployee = useCallback(
    (id?: string) => (id ? state.employees.find((e) => e.id === id) : undefined),
    [state.employees]
  );

  const getCompany = useCallback(
    (id?: string) => (id ? state.companies.find((c) => c.id === id) : undefined),
    [state.companies]
  );

  const buildActivity = useCallback(
    (
      prevState: AppState,
      task: Task,
      action: ActivityAction,
      summary: string,
      opts?: { previousValue?: string; newValue?: string; comment?: string; department?: Department }
    ): ActivityEvent => ({
      id: generateId('act'),
      taskId: task.id,
      taskCode: task.code,
      taskTitle: task.title,
      companyId: task.companyId,
      department: opts?.department || task.department,
      actorId: prevState.currentUserId,
      action,
      summary,
      previousValue: opts?.previousValue,
      newValue: opts?.newValue,
      comment: opts?.comment,
      timestamp: new Date().toISOString(),
    }),
    []
  );

  const buildNotification = useCallback(
    (
      recipientId: string,
      type: NotificationItem['type'],
      title: string,
      message: string,
      task?: Pick<Task, 'id' | 'code'>
    ): NotificationItem => ({
      id: generateId('notif'),
      recipientId,
      type,
      title,
      message,
      taskId: task?.id,
      taskCode: task?.code,
      read: false,
      createdAt: new Date().toISOString(),
    }),
    []
  );

  const createTask = useCallback(
    (input: CreateTaskInput): Task => {
      const now = new Date().toISOString();
      const comp = state.companies.find((c) => c.id === input.companyId);
      const existingCount = state.tasks.filter((t) => t.companyId === input.companyId).length;
      const code = `${comp?.shortCode || 'TSK'}-${120 + existingCount + 1}`;
      const newTaskId = generateId('task');

      const subtasks: Subtask[] = (input.subtasks || [])
        .filter((s) => s.title.trim())
        .map((s) => ({
          id: generateId('sub'),
          title: s.title.trim(),
          assigneeId: s.assigneeId || input.assignedToId,
          status: 'pending',
          deadline: s.deadline || input.deadline,
          comments: [],
        }));

      const attachments: Attachment[] = (input.attachments || [])
        .filter((a) => a.label.trim() && a.url.trim())
        .map((a) => ({
          id: generateId('att'),
          label: a.label.trim(),
          url: a.url.trim(),
          type: a.type,
          uploadedBy: state.currentUserId,
          uploadedAt: now,
        }));

      // Auto-route initial next assignee from workflow template if available
      let derivedNextId = input.nextAssigneeId;
      if (!derivedNextId && input.workflowTemplateId) {
        const tpl = state.workflowTemplates.find((w) => w.id === input.workflowTemplateId);
        const stage1Role = tpl?.stages[1]?.defaultRole;
        if (stage1Role) {
          derivedNextId = state.employees.find((e) => e.role === stage1Role)?.id;
        }
      }

      const newTask: Task = {
        id: newTaskId,
        code,
        title: input.title.trim(),
        companyId: input.companyId,
        department: input.department,
        category: input.category,
        briefing: input.briefing.trim(),
        requestedById: input.requestedById,
        assignedToId: input.assignedToId,
        previousAssigneeIds: [],
        reviewerId: input.reviewerId,
        nextAssigneeId: derivedNextId,
        createdById: state.currentUserId,
        createdAt: now,
        updatedAt: now,
        stageEnteredAt: now,
        priority: input.priority,
        startDate: input.startDate || getTodayDateKey(state.settings.timezone),
        deadline: input.deadline,
        estimatedHours: Number(input.estimatedHours) || 2,
        actualHours: 0,
        status: input.status,
        workflowTemplateId: input.workflowTemplateId,
        currentStageIndex: 0,
        requiresFinalApproval: input.requiresFinalApproval,
        approvalStatus: input.status === 'final_approval_pending' || input.status === 'under_review' ? 'awaiting' : 'none',
        approvalHistory: [],
        subtasks,
        attachments,
        comments: [],
        socialMedia: input.socialMedia,
        scheduledHour: input.scheduledHour,
        durationHours: input.durationHours,
      };

      const assignee = state.employees.find((e) => e.id === newTask.assignedToId);
      const actCreated = buildActivity(state, newTask, 'task_created', `Created task ${newTask.code} (${newTask.title}).`);
      const actAssigned = buildActivity(state, newTask, 'task_assigned', `Assigned to ${assignee?.name || 'team member'}.`, {
        newValue: assignee?.name,
      });

      const notifs: NotificationItem[] = [];
      if (newTask.assignedToId !== state.currentUserId) {
        notifs.push(
          buildNotification(
            newTask.assignedToId,
            'assignment',
            'New task assigned',
            `${currentUser?.name || 'Teammate'} assigned ${newTask.code}: ${newTask.title}.`,
            newTask
          )
        );
      }

      if (isLiveMode && authUser) {
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', newTask.id), serializeTaskForFs(newTask, true, authUser.uid)).catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/tasks/${newTask.id}`)
        );
        writeActivityFs(actCreated);
        writeActivityFs(actAssigned);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: [newTask, ...prev.tasks],
          activities: [actAssigned, actCreated, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({
        title: `Task ${code} created`,
        description: isLiveMode ? 'Synced live to Cloud Firestore.' : 'Logged in Daily Summary.',
        variant: 'success',
      });

      return newTask;
    },
    [state, currentUser, isLiveMode, authUser, serializeTaskForFs, writeActivityFs, writeNotificationFs, buildActivity, buildNotification, showToast]
  );

  const updateTask = useCallback(
    (taskId: string, patch: Partial<Task>, reason?: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();

      const materialFieldsChanged =
        oldTask.approvalStatus === 'approved' &&
        ((patch.briefing !== undefined && patch.briefing !== oldTask.briefing) ||
          (patch.title !== undefined && patch.title !== oldTask.title) ||
          (patch.socialMedia !== undefined && JSON.stringify(patch.socialMedia) !== JSON.stringify(oldTask.socialMedia)));

      const updated: Task = {
        ...oldTask,
        ...patch,
        updatedAt: now,
        ...(patch.status && patch.status !== oldTask.status ? { stageEnteredAt: now } : {}),
        ...(patch.status === 'completed' ? { completedAt: now } : {}),
        ...(materialFieldsChanged
          ? { approvalStatus: 'awaiting' as const, materiallyChangedSinceApproval: true }
          : {}),
      };

      const activitiesToAdd: ActivityEvent[] = [];
      const notificationsToAdd: NotificationItem[] = [];

      if (patch.title && patch.title !== oldTask.title) {
        activitiesToAdd.push(buildActivity(state, updated, 'status_changed', `Renamed task title.`, { previousValue: oldTask.title, newValue: patch.title }));
      }
      if (patch.briefing !== undefined && patch.briefing !== oldTask.briefing) {
        activitiesToAdd.push(buildActivity(state, updated, 'briefing_added', `Updated task briefing.`));
      }
      if (patch.deadline && patch.deadline !== oldTask.deadline) {
        activitiesToAdd.push(
          buildActivity(state, updated, 'deadline_modified', `Updated deadline from ${oldTask.deadline} to ${patch.deadline}.`, {
            previousValue: oldTask.deadline,
            newValue: patch.deadline,
            comment: reason,
          })
        );
      }
      if (patch.assignedToId && patch.assignedToId !== oldTask.assignedToId) {
        const prevEmp = state.employees.find((e) => e.id === oldTask.assignedToId);
        const nextEmp = state.employees.find((e) => e.id === patch.assignedToId);
        updated.previousAssigneeIds = Array.from(new Set([...oldTask.previousAssigneeIds, oldTask.assignedToId]));
        activitiesToAdd.push(
          buildActivity(state, updated, 'task_transferred', `Reassigned from ${prevEmp?.name || 'Unassigned'} to ${nextEmp?.name || 'Team'}.`, {
            previousValue: prevEmp?.name,
            newValue: nextEmp?.name,
            comment: reason,
          })
        );
        if (patch.assignedToId !== state.currentUserId) {
          notificationsToAdd.push(
            buildNotification(patch.assignedToId, 'assignment', 'Task assigned to you', `${updated.code}: ${updated.title}`, updated)
          );
        }
      }
      if (patch.status && patch.status !== oldTask.status) {
        activitiesToAdd.push(
          buildActivity(
            state,
            updated,
            patch.status === 'completed' ? 'task_completed' : 'status_changed',
            `Changed status from ${STATUS_META[oldTask.status].label} to ${STATUS_META[patch.status].label}.`,
            {
              previousValue: STATUS_META[oldTask.status].label,
              newValue: STATUS_META[patch.status].label,
              comment: reason,
            }
          )
        );
      }
      if (materialFieldsChanged) {
        activitiesToAdd.push(
          buildActivity(state, updated, 'approval_requested', 'Material change detected after approval — re-approval required.')
        );
      }

      if (isLiveMode && authUser) {
        const fsPatch = stripUndefined({
          ...patch,
          dependsOnTaskIds: patch.dependsOnTaskIds ? patch.dependsOnTaskIds.slice(0, 20) : undefined,
          previousAssigneeIds: updated.previousAssigneeIds.slice(0, 25),
          stageEnteredAt: updated.stageEnteredAt,
          completedAt: updated.completedAt,
          approvalStatus: updated.approvalStatus,
          materiallyChangedSinceApproval: Boolean(updated.materiallyChangedSinceApproval),
          updatedAt: serverTimestamp(),
        });
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), fsPatch).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        activitiesToAdd.forEach(writeActivityFs);
        notificationsToAdd.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [...activitiesToAdd, ...prev.activities],
          notifications: [...notificationsToAdd, ...prev.notifications],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs]
  );

  const moveTaskStatus = useCallback(
    (taskId: string, newStatus: TaskStatus): boolean => {
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task || task.status === newStatus) return true;

      if (newStatus === 'completed' && task.requiresFinalApproval && task.approvalStatus !== 'approved') {
        showToast({
          title: 'Approval required before completion',
          description: `${task.code} requires mandatory final approval. Submit it for approval first.`,
          variant: 'warning',
        });
        return false;
      }

      if (newStatus === 'approved' && !currentUser.permissions.canApproveFinal && task.reviewerId !== currentUser.id) {
        showToast({
          title: 'Approval permission required',
          description: 'Only the assigned reviewer or a Director/CA/CS can mark a task as Approved.',
          variant: 'error',
        });
        return false;
      }

      updateTask(taskId, {
        status: newStatus,
        ...(newStatus === 'under_review' || newStatus === 'final_approval_pending' ? { approvalStatus: 'awaiting' } : {}),
        ...(newStatus === 'approved' ? { approvalStatus: 'approved' } : {}),
        ...(newStatus === 'changes_required' ? { approvalStatus: 'changes_requested' } : {}),
      });

      showToast({ title: `${task.code} moved to ${STATUS_META[newStatus].label}`, variant: 'info' });
      return true;
    },
    [state.tasks, currentUser, updateTask, showToast]
  );

  const handoverTask = useCallback(
    (taskId: string, payload: HandoverPayload) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();
      const actor = currentUser;
      const tpl = state.workflowTemplates.find((w) => w.id === oldTask.workflowTemplateId);

      let newStatus: TaskStatus = oldTask.status;
      let approvalStatus = oldTask.approvalStatus;
      let action: ActivityAction = 'task_transferred';
      let summary = '';
      const newPrevAssignees = new Set(oldTask.previousAssigneeIds);
      let assignedToId = oldTask.assignedToId;
      let reviewerId = payload.reviewerId || oldTask.reviewerId;
      let nextAssigneeId = oldTask.nextAssigneeId;
      let nextStageIndex = oldTask.currentStageIndex ?? 0;

      if (payload.action === 'submit_review') {
        newStatus = 'under_review';
        approvalStatus = 'awaiting';
        action = 'content_submitted';
        summary = `Submitted work for review to ${getEmployee(reviewerId)?.name || 'reviewer'}.`;
      } else if (payload.action === 'request_approval') {
        newStatus = 'final_approval_pending';
        approvalStatus = 'awaiting';
        action = 'approval_requested';
        summary = `Requested final approval from ${getEmployee(reviewerId)?.name || 'Director'}.`;
      } else if (payload.action === 'assign_next') {
        if (oldTask.assignedToId) newPrevAssignees.add(oldTask.assignedToId);
        assignedToId = payload.nextAssigneeId || oldTask.assignedToId;
        newStatus = 'pending';
        action = 'task_transferred';
        summary = `Handed over task to ${getEmployee(assignedToId)?.name || 'next employee'}.`;
        nextStageIndex += 1;
      } else if (payload.action === 'return_changes') {
        const latestPrev =
          oldTask.previousAssigneeIds[oldTask.previousAssigneeIds.length - 1] ||
          oldTask.requestedById ||
          oldTask.createdById;
        const returnToId = payload.nextAssigneeId || latestPrev || oldTask.assignedToId;
        if (oldTask.assignedToId && returnToId !== oldTask.assignedToId) {
          newPrevAssignees.add(oldTask.assignedToId);
        }
        assignedToId = returnToId;
        nextStageIndex = Math.max(0, nextStageIndex - 1);
        newStatus = 'changes_required';
        approvalStatus = 'changes_requested';
        action = 'changes_requested';
        summary = `Sent back to ${getEmployee(returnToId)?.name || 'previous owner'} for changes.`;
      } else if (payload.action === 'complete_stage') {
        if (tpl && nextStageIndex < tpl.stages.length - 1) {
          nextStageIndex += 1;
          const stage = tpl.stages[nextStageIndex];
          newStatus = stage.statusMapping;
          if (stage.requiresApproval) approvalStatus = 'awaiting';

          // Auto-routing: pick specified next assignee OR match employee by stage's defaultRole!
          const autoMatch =
            !payload.nextAssigneeId && stage.defaultRole
              ? state.employees.find((e) => e.role === stage.defaultRole && e.companyIds.includes(oldTask.companyId)) ||
                state.employees.find((e) => e.role === stage.defaultRole)
              : undefined;

          const routedTo = payload.nextAssigneeId || autoMatch?.id || oldTask.assignedToId;
          if (routedTo !== oldTask.assignedToId) {
            newPrevAssignees.add(oldTask.assignedToId);
            assignedToId = routedTo;
          }
          if (stage.requiresApproval && autoMatch) {
            reviewerId = autoMatch.id;
          }

          // Compute upcoming stage owner preview
          const afterNext = tpl.stages[nextStageIndex + 1];
          if (afterNext?.defaultRole) {
            nextAssigneeId = state.employees.find((e) => e.role === afterNext.defaultRole)?.id;
          }

          summary = `Completed stage and auto-routed to "${stage.name}" (${getEmployee(assignedToId)?.name || 'owner'}).`;
        } else {
          newStatus = oldTask.requiresFinalApproval && oldTask.approvalStatus !== 'approved' ? 'final_approval_pending' : 'completed';
          summary = newStatus === 'completed' ? 'Marked final stage as completed.' : 'Stage complete — awaiting mandatory final approval.';
        }
        action = newStatus === 'completed' ? 'task_completed' : 'task_transferred';
      } else if (payload.action === 'mark_published') {
        newStatus = 'completed';
        action = 'post_published';
        summary = 'Published social media post and closed task.';
      }

      const remarkMentionId =
        payload.action === 'return_changes' ? assignedToId : payload.nextAssigneeId;
      const nextComments = payload.comment.trim()
        ? [
            ...oldTask.comments,
            {
              id: generateId('cm'),
              authorId: state.currentUserId,
              content: payload.comment.trim(),
              type: (payload.action === 'return_changes' ? 'issue' : 'handover') as TaskComment['type'],
              mentions: remarkMentionId ? [remarkMentionId] : [],
              createdAt: now,
              replies: [],
            },
          ]
        : oldTask.comments;

      const updated: Task = {
        ...oldTask,
        status: newStatus,
        approvalStatus,
        assignedToId,
        previousAssigneeIds: Array.from(newPrevAssignees),
        reviewerId,
        nextAssigneeId,
        currentStageIndex: nextStageIndex,
        updatedAt: now,
        stageEnteredAt: now,
        completedAt: newStatus === 'completed' ? now : oldTask.completedAt,
        socialMedia: payload.publishedPostLink
          ? { ...oldTask.socialMedia, publishedPostLink: payload.publishedPostLink }
          : oldTask.socialMedia,
        comments: nextComments,
      };

      const act = buildActivity(state, updated, action, summary, {
        previousValue: STATUS_META[oldTask.status].label,
        newValue: STATUS_META[newStatus].label,
        comment: payload.comment.trim() || undefined,
      });

      const notifyTarget =
        payload.action === 'submit_review' || payload.action === 'request_approval'
          ? reviewerId
          : assignedToId;
      const notifs: NotificationItem[] = [];
      if (notifyTarget && notifyTarget !== state.currentUserId) {
        notifs.push(
          buildNotification(
            notifyTarget,
            payload.action === 'request_approval' || payload.action === 'submit_review'
              ? 'approval_requested'
              : payload.action === 'return_changes'
                ? 'changes_requested'
                : 'handover',
            summary,
            `${actor.name} on ${updated.code}: ${payload.comment || updated.title}`,
            updated
          )
        );
      }

      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId),
          stripUndefined({
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            assignedToId: updated.assignedToId,
            previousAssigneeIds: updated.previousAssigneeIds.slice(0, 25),
            reviewerId: updated.reviewerId,
            nextAssigneeId: updated.nextAssigneeId,
            currentStageIndex: updated.currentStageIndex,
            stageEnteredAt: updated.stageEnteredAt,
            completedAt: updated.completedAt,
            socialMedia: updated.socialMedia,
            comments: updated.comments.slice(0, 50),
            updatedAt: serverTimestamp(),
          })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [act, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({ title: 'Workflow updated', description: summary, variant: 'success' });
    },
    [state, currentUser, getEmployee, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs, showToast]
  );

  const reviewTask = useCallback(
    (taskId: string, decision: 'approved' | 'changes_requested', comment: string, stageName?: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();

      const record = {
        id: generateId('app'),
        approverId: state.currentUserId,
        decision,
        stage: stageName || (oldTask.status === 'final_approval_pending' ? 'Final Approval' : 'Stage Review'),
        comment: comment.trim(),
        timestamp: now,
      };
      const newStatus: TaskStatus = decision === 'approved' ? 'approved' : 'changes_required';
      const updated: Task = {
        ...oldTask,
        status: newStatus,
        approvalStatus: decision,
        materiallyChangedSinceApproval: false,
        approvalHistory: [record, ...oldTask.approvalHistory].slice(0, 25),
        updatedAt: now,
        stageEnteredAt: now,
      };

      const act = buildActivity(
        state,
        updated,
        decision === 'approved'
          ? oldTask.category === 'Graphic Design' || oldTask.category === 'Social Media'
            ? 'design_approved'
            : 'task_approved'
          : 'changes_requested',
        decision === 'approved'
          ? `Approved "${record.stage}" for ${updated.code}.`
          : `Requested changes on "${record.stage}" for ${updated.code}.`,
        { previousValue: STATUS_META[oldTask.status].label, newValue: STATUS_META[newStatus].label, comment: comment.trim() || undefined }
      );

      const notifs: NotificationItem[] = [];
      if (updated.assignedToId !== state.currentUserId) {
        notifs.push(
          buildNotification(
            updated.assignedToId,
            decision === 'approved' ? 'approval_received' : 'changes_requested',
            decision === 'approved' ? `${updated.code} approved` : `Changes requested on ${updated.code}`,
            `${currentUser.name}: ${comment.trim() || (decision === 'approved' ? 'Ready to proceed.' : 'Please review feedback.')}`,
            updated
          )
        );
      }

      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
          status: updated.status,
          approvalStatus: updated.approvalStatus,
          materiallyChangedSinceApproval: false,
          approvalHistory: updated.approvalHistory,
          stageEnteredAt: updated.stageEnteredAt,
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [act, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({
        title: decision === 'approved' ? 'Task approved' : 'Changes requested',
        description: 'Decision logged with exact timestamp.',
        variant: decision === 'approved' ? 'success' : 'warning',
      });
    },
    [state, currentUser, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs, showToast]
  );

  const bulkApproveTasks = useCallback(
    (taskIds: string[], comment = 'Approved in bulk review'): number => {
      const eligible = taskIds
        .map((id) => state.tasks.find((t) => t.id === id))
        .filter((t): t is Task => Boolean(t && (t.status === 'under_review' || t.status === 'final_approval_pending')));
      if (eligible.length === 0) return 0;

      const now = new Date().toISOString();
      const updatedMap = new Map<string, Task>();
      const acts: ActivityEvent[] = [];
      const notifs: NotificationItem[] = [];

      eligible.forEach((oldTask) => {
        const record = {
          id: generateId('app'),
          approverId: state.currentUserId,
          decision: 'approved' as const,
          stage: oldTask.status === 'final_approval_pending' ? 'Final Approval' : 'Stage Review',
          comment: comment.trim(),
          timestamp: now,
        };
        const updated: Task = {
          ...oldTask,
          status: 'approved',
          approvalStatus: 'approved',
          materiallyChangedSinceApproval: false,
          approvalHistory: [record, ...oldTask.approvalHistory].slice(0, 25),
          updatedAt: now,
          stageEnteredAt: now,
        };
        updatedMap.set(oldTask.id, updated);
        acts.push(
          buildActivity(state, updated, 'task_approved', `Approved "${record.stage}" for ${updated.code} (bulk).`, {
            previousValue: STATUS_META[oldTask.status].label,
            newValue: STATUS_META.approved.label,
            comment: comment.trim() || undefined,
          })
        );
        if (updated.assignedToId !== state.currentUserId) {
          notifs.push(
            buildNotification(
              updated.assignedToId,
              'approval_received',
              `${updated.code} approved`,
              `${currentUser.name}: ${comment.trim() || 'Ready to proceed.'}`,
              updated
            )
          );
        }
      });

      if (isLiveMode && authUser) {
        updatedMap.forEach((updated, taskId) => {
          updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            materiallyChangedSinceApproval: false,
            approvalHistory: updated.approvalHistory,
            stageEnteredAt: updated.stageEnteredAt,
            updatedAt: serverTimestamp(),
          }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        });
        acts.forEach(writeActivityFs);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => updatedMap.get(t.id) || t),
          activities: [...acts, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({
        title: `${eligible.length} task${eligible.length === 1 ? '' : 's'} approved`,
        description: 'All decisions recorded in the audit log.',
        variant: 'success',
      });
      return eligible.length;
    },
    [state, currentUser, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs, showToast]
  );

  const bulkRequestChangesTasks = useCallback(
    (taskIds: string[], comment = 'Changes requested in bulk review'): number => {
      const eligible = taskIds
        .map((id) => state.tasks.find((t) => t.id === id))
        .filter((t): t is Task => Boolean(t && (t.status === 'under_review' || t.status === 'final_approval_pending')));
      if (eligible.length === 0) return 0;

      const note = comment.trim() || 'Changes requested in bulk review';
      const now = new Date().toISOString();
      const updatedMap = new Map<string, Task>();
      const acts: ActivityEvent[] = [];
      const notifs: NotificationItem[] = [];

      eligible.forEach((oldTask) => {
        const record = {
          id: generateId('app'),
          approverId: state.currentUserId,
          decision: 'changes_requested' as const,
          stage: oldTask.status === 'final_approval_pending' ? 'Final Approval' : 'Stage Review',
          comment: note,
          timestamp: now,
        };
        const updated: Task = {
          ...oldTask,
          status: 'changes_required',
          approvalStatus: 'changes_requested',
          materiallyChangedSinceApproval: false,
          approvalHistory: [record, ...oldTask.approvalHistory].slice(0, 25),
          updatedAt: now,
          stageEnteredAt: now,
        };
        updatedMap.set(oldTask.id, updated);
        acts.push(
          buildActivity(state, updated, 'changes_requested', `Requested changes on "${record.stage}" for ${updated.code} (bulk).`, {
            previousValue: STATUS_META[oldTask.status].label,
            newValue: STATUS_META.changes_required.label,
            comment: note,
          })
        );
        if (updated.assignedToId !== state.currentUserId) {
          notifs.push(
            buildNotification(
              updated.assignedToId,
              'changes_requested',
              `Changes requested on ${updated.code}`,
              `${currentUser.name}: ${note}`,
              updated
            )
          );
        }
      });

      if (isLiveMode && authUser) {
        updatedMap.forEach((updated, taskId) => {
          updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
            status: updated.status,
            approvalStatus: updated.approvalStatus,
            materiallyChangedSinceApproval: false,
            approvalHistory: updated.approvalHistory,
            stageEnteredAt: updated.stageEnteredAt,
            updatedAt: serverTimestamp(),
          }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        });
        acts.forEach(writeActivityFs);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => updatedMap.get(t.id) || t),
          activities: [...acts, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({
        title: `Changes requested on ${eligible.length} task${eligible.length === 1 ? '' : 's'}`,
        description: 'Owners have been notified with your feedback.',
        variant: 'warning',
      });
      return eligible.length;
    },
    [state, currentUser, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs, showToast]
  );

  const nudgeTaskReviewer = useCallback(
    (taskId: string) => {
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const recipientId =
        task.reviewerId ||
        state.employees.find((e) => e.permissions.canApproveFinal)?.id ||
        state.currentUserId;
      const reviewer = state.employees.find((e) => e.id === recipientId);

      const notif = buildNotification(
        recipientId,
        'approval_requested',
        `Reminder: ${task.code} awaiting approval`,
        `${currentUser.name} sent a reminder to review "${task.title}".`,
        task
      );
      const act = buildActivity(
        state,
        task,
        'approval_nudged',
        `Sent approval reminder to ${reviewer?.name || 'reviewer'}.`
      );

      if (isLiveMode && authUser) {
        writeNotificationFs(notif);
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          notifications: [notif, ...prev.notifications],
          activities: [act, ...prev.activities],
        }));
      }
      showToast({
        title: 'Reminder sent',
        description: `Notified ${reviewer?.name || 'approver'} about ${task.code}.`,
        variant: 'info',
      });
    },
    [state, currentUser, isLiveMode, authUser, buildNotification, buildActivity, writeNotificationFs, writeActivityFs, showToast]
  );

  const escalatedSessionRef = useRef<Set<string>>(new Set());
  const autoEscalationRanRef = useRef(false);

  const escalateOverdueApprovals = useCallback(
    (opts?: { silent?: boolean }): number => {
      const slaHours = Math.max(1, state.settings.stalledApprovalHours || 24);
      const nowMs = Date.now();
      const windowMs = slaHours * 60 * 60 * 1000;

      const recentlyEscalated = new Set<string>(escalatedSessionRef.current);
      state.activities.forEach((ev) => {
        if (ev.action === 'approval_escalated') {
          const evMs = new Date(ev.timestamp).getTime();
          if (nowMs - evMs < windowMs) {
            recentlyEscalated.add(ev.taskId);
          }
        }
      });

      const overdue = state.tasks.filter(
        (t) =>
          !t.archived &&
          (t.status === 'under_review' || t.status === 'final_approval_pending') &&
          getHoursInStage(t.stageEnteredAt) >= slaHours &&
          !recentlyEscalated.has(t.id)
      );

      if (overdue.length === 0) {
        if (!opts?.silent) {
          showToast({
            title: 'SLA check complete',
            description: 'No newly breached reviews awaiting escalation.',
            variant: 'info',
          });
        }
        return 0;
      }

      const approverIds = state.employees
        .filter((e) => e.permissions.canApproveFinal || e.role === 'Director' || e.role === 'Administrator')
        .map((e) => e.id);

      const acts: ActivityEvent[] = [];
      const notifs: NotificationItem[] = [];

      overdue.forEach((task) => {
        escalatedSessionRef.current.add(task.id);
        const hrsInStage = Math.floor(getHoursInStage(task.stageEnteredAt));
        const overdueHrs = Math.max(1, hrsInStage - slaHours);

        const recipients = new Set<string>();
        if (task.reviewerId) recipients.add(task.reviewerId);
        approverIds.forEach((id) => recipients.add(id));

        recipients.forEach((recipientId) => {
          notifs.push(
            buildNotification(
              recipientId,
              'overdue',
              `SLA breached: ${task.code} (${overdueHrs}h overdue)`,
              `"${task.title}" has waited ${hrsInStage}h for review (SLA: ${slaHours}h). Please approve or request changes.`,
              task
            )
          );
        });

        acts.push(
          buildActivity(
            state,
            task,
            'approval_escalated',
            `Auto-escalated overdue review (${hrsInStage}h in stage vs ${slaHours}h SLA) to ${recipients.size} reviewer${recipients.size === 1 ? '' : 's'}.`
          )
        );
      });

      if (isLiveMode && authUser) {
        acts.forEach(writeActivityFs);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          activities: [...acts, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }

      showToast({
        title: `Escalated ${overdue.length} overdue review${overdue.length === 1 ? '' : 's'}`,
        description: `Reviewers and Directors notified for SLA breaches (> ${slaHours}h).`,
        variant: 'warning',
      });
      return overdue.length;
    },
    [state, isLiveMode, authUser, buildNotification, buildActivity, writeNotificationFs, writeActivityFs, showToast]
  );

  useEffect(() => {
    if (autoEscalationRanRef.current) return;
    if (workspaceLoading) return;
    if (!isLiveMode && !isDemoMode) return;
    if (state.tasks.length === 0) return;

    autoEscalationRanRef.current = true;
    const timer = window.setTimeout(() => {
      escalateOverdueApprovals({ silent: true });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [workspaceLoading, isLiveMode, isDemoMode, state.tasks.length, escalateOverdueApprovals]);

  const archiveTask = useCallback(
    (taskId: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();
      const updated: Task = { ...oldTask, archived: true, archivedAt: now, updatedAt: now };
      const act = buildActivity(state, updated, 'task_archived', `Archived task ${updated.code} (${updated.title}).`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
          archived: true,
          archivedAt: now,
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [act, ...prev.activities],
        }));
      }
      showToast({ title: `${oldTask.code} archived`, description: 'Filter "Show archived" to view or restore anytime.', variant: 'info' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const restoreTask = useCallback(
    (taskId: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();
      const updated: Task = { ...oldTask, archived: false, archivedAt: undefined, updatedAt: now };
      const act = buildActivity(state, updated, 'task_restored', `Restored archived task ${updated.code}.`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
          archived: false,
          archivedAt: '',
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [act, ...prev.activities],
        }));
      }
      showToast({ title: `${oldTask.code} restored`, description: 'Returned to active workspace.', variant: 'success' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const duplicateTask = useCallback(
    (taskId: string): Task | undefined => {
      const source = state.tasks.find((t) => t.id === taskId);
      if (!source) return undefined;
      const created = createTask({
        title: `${source.title} (Copy)`,
        companyId: source.companyId,
        department: source.department,
        category: source.category,
        briefing: source.briefing,
        requestedById: state.currentUserId,
        assignedToId: source.assignedToId,
        reviewerId: source.reviewerId,
        nextAssigneeId: source.nextAssigneeId,
        priority: source.priority,
        startDate: getTodayDateKey(state.settings.timezone),
        deadline: source.deadline >= getTodayDateKey(state.settings.timezone) ? source.deadline : getTodayDateKey(state.settings.timezone),
        estimatedHours: source.estimatedHours,
        status: 'pending',
        workflowTemplateId: source.workflowTemplateId,
        requiresFinalApproval: source.requiresFinalApproval,
        subtasks: source.subtasks.map((s) => ({ title: s.title, assigneeId: s.assigneeId, deadline: s.deadline })),
        socialMedia: source.socialMedia ? { ...source.socialMedia, publishedPostLink: undefined } : undefined,
      });
      const act = buildActivity(state, created, 'task_duplicated', `Duplicated from ${source.code}.`);
      if (isLiveMode && authUser) {
        writeActivityFs(act);
      } else {
        setState((prev) => ({ ...prev, activities: [act, ...prev.activities] }));
      }
      return created;
    },
    [state, createTask, buildActivity, isLiveMode, authUser, writeActivityFs]
  );

  const saveTaskAsTemplate = useCallback(
    (taskId: string, name: string) => {
      const source = state.tasks.find((t) => t.id === taskId);
      if (!source || !name.trim()) return;
      const id = generateId('tpl');
      const now = new Date().toISOString();
      const tpl: TaskTemplate = {
        id,
        name: name.trim().slice(0, 100),
        title: source.title.slice(0, 200),
        companyId: source.companyId,
        department: source.department,
        category: source.category,
        briefing: source.briefing.slice(0, 4000),
        priority: source.priority,
        estimatedHours: source.estimatedHours,
        workflowTemplateId: source.workflowTemplateId,
        requiresFinalApproval: source.requiresFinalApproval,
        subtasks: source.subtasks.slice(0, 30).map((s) => ({ title: s.title })),
        createdAt: now,
      };
      if (isLiveMode && authUser) {
        setDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'taskTemplates', id),
          stripUndefined({
            name: tpl.name,
            title: tpl.title,
            companyId: tpl.companyId,
            department: tpl.department,
            category: tpl.category,
            briefing: tpl.briefing,
            priority: tpl.priority,
            estimatedHours: tpl.estimatedHours,
            workflowTemplateId: tpl.workflowTemplateId,
            requiresFinalApproval: tpl.requiresFinalApproval,
            subtasks: tpl.subtasks,
            createdByUid: authUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/taskTemplates/${id}`));
      } else {
        setState((prev) => ({ ...prev, taskTemplates: [tpl, ...prev.taskTemplates] }));
      }
      showToast({ title: 'Template saved', description: `"${tpl.name}" is ready in Create Task.`, variant: 'success' });
    },
    [state.tasks, isLiveMode, authUser, showToast]
  );

  const deleteTaskTemplate = useCallback(
    (templateId: string) => {
      if (isLiveMode && authUser) {
        deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'taskTemplates', templateId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/taskTemplates/${templateId}`)
        );
      } else {
        setState((prev) => ({ ...prev, taskTemplates: prev.taskTemplates.filter((t) => t.id !== templateId) }));
      }
      showToast({ title: 'Template deleted', variant: 'info' });
    },
    [isLiveMode, authUser, showToast]
  );

  const toggleTaskBlocker = useCallback(
    (taskId: string, isBlocked: boolean, note?: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();
      const updated: Task = { ...oldTask, isBlocked, blockerNote: note, updatedAt: now };
      const act = buildActivity(
        state,
        updated,
        isBlocked ? 'issue_reported' : 'status_changed',
        isBlocked ? `Flagged task as blocked.` : `Resolved blocker on task.`,
        { comment: note }
      );
      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId),
          stripUndefined({ isBlocked, blockerNote: note || '', updatedAt: serverTimestamp() })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? updated : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const addSubtask = useCallback(
    (taskId: string, title: string, assigneeId: string, deadline: string) => {
      if (!title.trim()) return;
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const sub: Subtask = {
        id: generateId('sub'),
        title: title.trim(),
        assigneeId: assigneeId || oldTask.assignedToId,
        status: 'pending',
        deadline: deadline || oldTask.deadline,
        comments: [],
      };
      const nextSubtasks = [...oldTask.subtasks, sub].slice(0, 30);
      const act = buildActivity(state, oldTask, 'subtask_added', `Added subtask: ${sub.title}`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { subtasks: nextSubtasks, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: nextSubtasks, updatedAt: new Date().toISOString() } : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const updateSubtask = useCallback(
    (taskId: string, subtaskId: string, patch: Partial<Pick<Subtask, 'title' | 'assigneeId' | 'deadline'>>) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const target = oldTask.subtasks.find((s) => s.id === subtaskId);
      if (!target) return;
      const nextSubtasks = oldTask.subtasks.map((s) => (s.id === subtaskId ? { ...s, ...patch } : s));
      const act = buildActivity(state, oldTask, 'subtask_updated', `Updated subtask "${patch.title || target.title}".`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { subtasks: nextSubtasks, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: nextSubtasks, updatedAt: new Date().toISOString() } : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const updateSubtaskStatus = useCallback(
    (taskId: string, subtaskId: string, status: TaskStatus) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const target = oldTask.subtasks.find((s) => s.id === subtaskId);
      if (!target) return;
      const now = new Date().toISOString();
      const nextSubtasks = oldTask.subtasks.map((s) =>
        s.id === subtaskId
          ? {
              ...s,
              status,
              completedAt: status === 'completed' ? now : undefined,
              completedBy: status === 'completed' ? state.currentUserId : undefined,
            }
          : s
      );
      const act = buildActivity(
        state,
        oldTask,
        status === 'completed' ? 'subtask_completed' : 'status_changed',
        status === 'completed' ? `Completed subtask: ${target.title}.` : `Updated subtask "${target.title}" to ${STATUS_META[status].label}.`
      );
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { subtasks: nextSubtasks, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: nextSubtasks, updatedAt: now } : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const deleteSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const target = oldTask.subtasks.find((s) => s.id === subtaskId);
      if (!target) return;
      const nextSubtasks = oldTask.subtasks.filter((s) => s.id !== subtaskId);
      const act = buildActivity(state, oldTask, 'subtask_deleted', `Removed subtask: ${target.title}.`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { subtasks: nextSubtasks, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: nextSubtasks, updatedAt: new Date().toISOString() } : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const addSubtaskComment = useCallback(
    (taskId: string, subtaskId: string, content: string) => {
      if (!content.trim()) return;
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const target = oldTask.subtasks.find((s) => s.id === subtaskId);
      const now = new Date().toISOString();
      const nextSubtasks = oldTask.subtasks.map((s) =>
        s.id === subtaskId
          ? { ...s, comments: [...s.comments, { id: generateId('sc'), authorId: state.currentUserId, content: content.trim(), createdAt: now }] }
          : s
      );
      const act = buildActivity(state, oldTask, 'comment_added', `Commented on subtask "${target?.title || ''}".`, { comment: content.trim() });
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { subtasks: nextSubtasks, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, subtasks: nextSubtasks, updatedAt: now } : t)),
          activities: [act, ...prev.activities],
        }));
      }
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs]
  );

  const addComment = useCallback(
    (
      taskId: string,
      content: string,
      type: TaskComment['type'],
      mentions: string[],
      parentCommentId?: string,
      attachment?: { label: string; url: string; type: 'file' | 'link' }
    ) => {
      if (!content.trim()) return;
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const now = new Date().toISOString();

      let nextComments = [...oldTask.comments];
      if (parentCommentId) {
        nextComments = nextComments.map((c) =>
          c.id === parentCommentId
            ? { ...c, replies: [...c.replies, { id: generateId('rep'), authorId: state.currentUserId, content: content.trim(), createdAt: now }] }
            : c
        );
      } else {
        nextComments.push({
          id: generateId('cm'),
          authorId: state.currentUserId,
          content: content.trim(),
          type,
          mentions,
          attachments: attachment
            ? [{ id: generateId('att'), label: attachment.label, url: attachment.url, type: attachment.type, uploadedBy: state.currentUserId, uploadedAt: now }]
            : undefined,
          createdAt: now,
          replies: [],
          readBy: [state.currentUserId],
        });
      }
      nextComments = nextComments.slice(-50);

      const act = buildActivity(
        state,
        oldTask,
        type === 'issue' ? 'issue_reported' : 'comment_added',
        type === 'issue' ? `Reported issue / blocker on ${oldTask.code}.` : `Added ${parentCommentId ? 'reply' : 'comment'} on ${oldTask.code}.`,
        { comment: content.trim() }
      );
      const notifs: NotificationItem[] = [];
      mentions.forEach((empId) => {
        if (empId !== state.currentUserId) {
          notifs.push(buildNotification(empId, 'mention', `Mentioned on ${oldTask.code}`, `${currentUser.name}: ${content.trim()}`, oldTask));
        }
      });

      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId),
          stripUndefined({
            comments: nextComments,
            isBlocked: type === 'issue' ? true : oldTask.isBlocked,
            blockerNote: type === 'issue' ? content.trim() : oldTask.blockerNote,
            updatedAt: serverTimestamp(),
          })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
        notifs.forEach(writeNotificationFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) =>
            t.id === taskId
              ? { ...t, comments: nextComments, isBlocked: type === 'issue' ? true : t.isBlocked, blockerNote: type === 'issue' ? content.trim() : t.blockerNote, updatedAt: now }
              : t
          ),
          activities: [act, ...prev.activities],
          notifications: [...notifs, ...prev.notifications],
        }));
      }
    },
    [state, currentUser, isLiveMode, authUser, buildActivity, buildNotification, writeActivityFs, writeNotificationFs]
  );

  const togglePinComment = useCallback(
    (taskId: string, commentId: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const target = oldTask.comments.find((c) => c.id === commentId);
      if (!target) return;
      const willPin = !target.pinned;
      const now = new Date().toISOString();
      const nextComments = oldTask.comments.map((c) =>
        c.id === commentId
          ? {
              ...c,
              pinned: willPin,
              pinnedAt: willPin ? now : undefined,
              pinnedById: willPin ? state.currentUserId : undefined,
            }
          : c
      );
      const act = buildActivity(
        state,
        oldTask,
        willPin ? 'comment_pinned' : 'comment_unpinned',
        willPin ? `Pinned a comment on ${oldTask.code}.` : `Unpinned a comment on ${oldTask.code}.`,
        { comment: target.content.slice(0, 200) }
      );
      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId),
          stripUndefined({
            comments: nextComments.map((c) => stripUndefined(c as unknown as Record<string, unknown>)),
            updatedAt: serverTimestamp(),
          })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, comments: nextComments, updatedAt: now } : t)),
          activities: [act, ...prev.activities],
        }));
      }
      showToast({ title: willPin ? 'Comment pinned' : 'Comment unpinned', variant: 'info' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const markCommentsRead = useCallback(
    (taskId: string) => {
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask || oldTask.comments.length === 0) return;
      const uid = state.currentUserId;
      let changed = false;
      const nextComments = oldTask.comments.map((c) => {
        const readBy = Array.isArray(c.readBy) ? c.readBy : [c.authorId];
        if (!readBy.includes(uid)) {
          changed = true;
          return { ...c, readBy: [...readBy, uid].slice(0, 40) };
        }
        return c;
      });
      if (!changed) return;
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
          comments: nextComments.map((c) => stripUndefined(c as unknown as Record<string, unknown>)),
          updatedAt: serverTimestamp(),
        }).catch(() => {
          // Silently skip read receipt contention if needed
        });
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, comments: nextComments } : t)),
        }));
      }
    },
    [state.tasks, state.currentUserId, isLiveMode, authUser]
  );

  const bulkUpdateTasks = useCallback(
    (
      taskIds: string[],
      patch: { status?: TaskStatus; priority?: TaskPriority; assignedToId?: string; archived?: boolean }
    ): number => {
      if (taskIds.length === 0) return 0;
      const now = new Date().toISOString();
      const updatedIds = new Set<string>();
      const acts: ActivityEvent[] = [];
      let skippedApproval = 0;

      state.tasks.forEach((t) => {
        if (!taskIds.includes(t.id)) return;
        if (patch.status === 'completed' && t.requiresFinalApproval && t.approvalStatus !== 'approved') {
          skippedApproval++;
          return;
        }
        updatedIds.add(t.id);
        const parts: string[] = [];
        if (patch.status && patch.status !== t.status) parts.push(`status → ${STATUS_META[patch.status].label}`);
        if (patch.priority && patch.priority !== t.priority) parts.push(`priority → ${patch.priority}`);
        if (patch.assignedToId && patch.assignedToId !== t.assignedToId) {
          const emp = state.employees.find((e) => e.id === patch.assignedToId);
          parts.push(`assignee → ${emp?.name || 'Member'}`);
        }
        if (patch.archived === true) parts.push('archived');
        if (patch.archived === false) parts.push('restored');
        if (parts.length > 0) {
          acts.push(
            buildActivity(
              state,
              t,
              patch.archived === true ? 'task_archived' : patch.archived === false ? 'task_restored' : 'status_changed',
              `Bulk updated ${t.code}: ${parts.join(', ')}.`
            )
          );
        }
      });

      if (updatedIds.size === 0) {
        if (skippedApproval > 0) {
          showToast({
            title: 'Approval required',
            description: `${skippedApproval} task(s) cannot be completed before approval.`,
            variant: 'warning',
          });
        }
        return 0;
      }

      if (isLiveMode && authUser) {
        updatedIds.forEach((id) => {
          const old = state.tasks.find((t) => t.id === id);
          if (!old) return;
          const fsPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
          if (patch.status && patch.status !== old.status) {
            fsPatch.status = patch.status;
            fsPatch.stageEnteredAt = now;
            if (patch.status === 'completed') fsPatch.completedAt = now;
          }
          if (patch.priority) fsPatch.priority = patch.priority;
          if (patch.assignedToId && patch.assignedToId !== old.assignedToId) {
            fsPatch.assignedToId = patch.assignedToId;
            fsPatch.previousAssigneeIds = Array.from(new Set([...old.previousAssigneeIds, old.assignedToId])).slice(0, 25);
          }
          if (patch.archived !== undefined) {
            fsPatch.archived = patch.archived;
            fsPatch.archivedAt = patch.archived ? now : '';
          }
          updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', id), fsPatch).catch((e) =>
            handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${id}`)
          );
        });
        acts.forEach(writeActivityFs);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => {
            if (!updatedIds.has(t.id)) return t;
            return {
              ...t,
              status: patch.status ?? t.status,
              stageEnteredAt: patch.status && patch.status !== t.status ? now : t.stageEnteredAt,
              completedAt: patch.status === 'completed' ? now : t.completedAt,
              priority: patch.priority ?? t.priority,
              assignedToId: patch.assignedToId ?? t.assignedToId,
              previousAssigneeIds:
                patch.assignedToId && patch.assignedToId !== t.assignedToId
                  ? Array.from(new Set([...t.previousAssigneeIds, t.assignedToId])).slice(0, 25)
                  : t.previousAssigneeIds,
              archived: patch.archived ?? t.archived,
              archivedAt: patch.archived === true ? now : patch.archived === false ? undefined : t.archivedAt,
              updatedAt: now,
            };
          }),
          activities: [...acts, ...prev.activities],
        }));
      }

      showToast({
        title: `Updated ${updatedIds.size} task${updatedIds.size === 1 ? '' : 's'}`,
        description: skippedApproval > 0 ? `${skippedApproval} skipped (pending approval).` : undefined,
        variant: 'success',
      });
      return updatedIds.size;
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const saveFilterView = useCallback(
    (name: string, filters: TaskFilters, shared = false) => {
      const trimmed = name.trim().slice(0, 60);
      if (!trimmed) return;
      const id = generateId('view');
      const now = new Date().toISOString();
      const view: SavedFilterView = {
        id,
        name: trimmed,
        filters: { ...filters },
        shared,
        createdById: state.currentUserId,
        createdAt: now,
      };
      if (isLiveMode && authUser) {
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'savedViews', id), {
          name: view.name,
          filters: view.filters,
          shared: view.shared,
          createdById: view.createdById,
          createdByUid: authUser.uid,
          createdAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/savedViews/${id}`));
      } else {
        setState((prev) => ({ ...prev, savedViews: [view, ...prev.savedViews] }));
      }
      showToast({ title: `Saved view "${trimmed}"`, variant: 'success' });
    },
    [state.currentUserId, isLiveMode, authUser, showToast]
  );

  const deleteFilterView = useCallback(
    (viewId: string) => {
      if (isLiveMode && authUser) {
        deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'savedViews', viewId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/savedViews/${viewId}`)
        );
      } else {
        setState((prev) => ({ ...prev, savedViews: prev.savedViews.filter((v) => v.id !== viewId) }));
      }
      showToast({ title: 'Saved view removed', variant: 'info' });
    },
    [isLiveMode, authUser, showToast]
  );

  const addAttachment = useCallback(
    (taskId: string, label: string, url: string, type: 'file' | 'link') => {
      if (!label.trim() || !url.trim()) return;
      const oldTask = state.tasks.find((t) => t.id === taskId);
      if (!oldTask) return;
      const att: Attachment = { id: generateId('att'), label: label.trim(), url: url.trim(), type, uploadedBy: state.currentUserId, uploadedAt: new Date().toISOString() };
      const nextAtts = [...oldTask.attachments, att].slice(0, 20);
      const act = buildActivity(state, oldTask, 'document_uploaded', `Attached ${type}: ${att.label}`);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { attachments: nextAtts, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, attachments: nextAtts, updatedAt: new Date().toISOString() } : t)),
          activities: [act, ...prev.activities],
        }));
      }
      showToast({ title: 'Attachment added', variant: 'success' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  // Workflow template CRUD
  const createWorkflowTemplate = useCallback(
    (name: string, description: string, category: string, stages: WorkflowStage[]) => {
      if (!name.trim() || stages.length === 0) return;
      const id = generateId('wf');
      const tpl: WorkflowTemplate = { id, name: name.trim(), description: description.trim(), category, stages: stages.slice(0, 15) };
      if (isLiveMode && authUser) {
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'workflows', id), {
          name: tpl.name.slice(0, 100),
          description: tpl.description.slice(0, 400),
          category: tpl.category.slice(0, 60),
          stages: tpl.stages,
          createdByUid: authUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/workflows/${id}`));
      } else {
        setState((prev) => ({ ...prev, workflowTemplates: [...prev.workflowTemplates, tpl] }));
      }
      showToast({ title: `Workflow "${tpl.name}" created`, variant: 'success' });
    },
    [isLiveMode, authUser, showToast]
  );

  const updateWorkflowTemplate = useCallback(
    (templateId: string, patch: Partial<Omit<WorkflowTemplate, 'id'>>) => {
      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'workflows', templateId),
          stripUndefined({ ...patch, stages: patch.stages?.slice(0, 15), updatedAt: serverTimestamp() })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/workflows/${templateId}`));
      } else {
        setState((prev) => ({
          ...prev,
          workflowTemplates: prev.workflowTemplates.map((w) => (w.id === templateId ? { ...w, ...patch } : w)),
        }));
      }
      showToast({ title: 'Workflow updated', variant: 'success' });
    },
    [isLiveMode, authUser, showToast]
  );

  const deleteWorkflowTemplate = useCallback(
    (templateId: string) => {
      if (isLiveMode && authUser) {
        deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'workflows', templateId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/workflows/${templateId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          workflowTemplates: prev.workflowTemplates.filter((w) => w.id !== templateId),
        }));
      }
      showToast({ title: 'Workflow deleted', variant: 'info' });
    },
    [isLiveMode, authUser, showToast]
  );

  // Recurring rules CRUD + Generator
  const createRecurringRule = useCallback(
    (input: CreateRecurringRuleInput) => {
      const id = generateId('rec');
      const rule: RecurringRule = {
        id,
        ...input,
        active: true,
        createdById: state.currentUserId,
        createdAt: new Date().toISOString(),
      };
      if (isLiveMode && authUser) {
        setDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'recurringRules', id),
          stripUndefined({
            title: rule.title.slice(0, 180),
            companyId: rule.companyId,
            department: rule.department,
            category: rule.category,
            briefing: rule.briefing.slice(0, 2000),
            assignedToId: rule.assignedToId,
            reviewerId: rule.reviewerId,
            priority: rule.priority,
            frequency: rule.frequency,
            nextDueDate: rule.nextDueDate,
            estimatedHours: rule.estimatedHours,
            workflowTemplateId: rule.workflowTemplateId,
            requiresFinalApproval: rule.requiresFinalApproval,
            active: true,
            createdByUid: authUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        ).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/recurringRules/${id}`));
      } else {
        setState((prev) => ({ ...prev, recurringRules: [rule, ...prev.recurringRules] }));
      }
      showToast({ title: `Recurring rule created`, description: `${rule.title} (${rule.frequency})`, variant: 'success' });
    },
    [state.currentUserId, isLiveMode, authUser, showToast]
  );

  const updateRecurringRule = useCallback(
    (ruleId: string, patch: Partial<RecurringRule>) => {
      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'recurringRules', ruleId),
          stripUndefined({ ...patch, updatedAt: serverTimestamp() })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/recurringRules/${ruleId}`));
      } else {
        setState((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)),
        }));
      }
    },
    [isLiveMode, authUser]
  );

  const deleteRecurringRule = useCallback(
    (ruleId: string) => {
      if (isLiveMode && authUser) {
        deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'recurringRules', ruleId)).catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/recurringRules/${ruleId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.filter((r) => r.id !== ruleId),
        }));
      }
      showToast({ title: 'Recurring rule removed', variant: 'info' });
    },
    [isLiveMode, authUser, showToast]
  );

  const generateDueRecurringTasks = useCallback(() => {
    const today = getTodayDateKey(state.settings.timezone);
    const dueRules = state.recurringRules.filter((r) => r.active && r.nextDueDate <= today);
    if (dueRules.length === 0) {
      showToast({ title: 'No recurring tasks due today', description: 'All active schedules are up to date.', variant: 'info' });
      return 0;
    }

    dueRules.forEach((rule) => {
      createTask({
        title: rule.title,
        companyId: rule.companyId,
        department: rule.department,
        category: rule.category,
        briefing: rule.briefing,
        requestedById: state.currentUserId,
        assignedToId: rule.assignedToId,
        reviewerId: rule.reviewerId,
        priority: rule.priority,
        startDate: today,
        deadline: rule.nextDueDate,
        estimatedHours: rule.estimatedHours,
        status: 'pending',
        workflowTemplateId: rule.workflowTemplateId,
        requiresFinalApproval: rule.requiresFinalApproval,
      });
      updateRecurringRule(rule.id, {
        nextDueDate: getNextRecurrenceDate(rule.nextDueDate, rule.frequency),
        lastGeneratedAt: new Date().toISOString(),
      });
    });

    showToast({
      title: `Generated ${dueRules.length} recurring task${dueRules.length > 1 ? 's' : ''}`,
      description: 'Next due dates advanced automatically.',
      variant: 'success',
    });
    return dueRules.length;
  }, [state.recurringRules, state.settings.timezone, state.currentUserId, createTask, updateRecurringRule, showToast]);

  // Timer actions
  const startTimer = useCallback(
    (taskId: string) => {
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const now = new Date().toISOString();
      const nextStatus = task.status === 'pending' || task.status === 'briefing' ? 'in_progress' : task.status;
      const act = buildActivity(state, task, 'work_started', `Started working on ${task.code}.`);

      if (isLiveMode && authUser) {
        if (nextStatus !== task.status) {
          updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { status: nextStatus, updatedAt: serverTimestamp() }).catch((e) =>
            handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
          );
        }
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status: nextStatus, updatedAt: now } : t)),
          activities: [act, ...prev.activities],
        }));
      }

      setState((prev) => ({
        ...prev,
        activeTimer: { taskId, employeeId: prev.currentUserId, startedAt: now, elapsedSecondsBeforePause: 0, running: true },
      }));
      showToast({ title: 'Timer started', description: 'Work start recorded in Daily Summary.', variant: 'info' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const pauseTimer = useCallback(() => {
    setState((prev) => {
      if (!prev.activeTimer || !prev.activeTimer.running) return prev;
      const elapsedSinceStart = Math.floor((Date.now() - new Date(prev.activeTimer.startedAt).getTime()) / 1000);
      return {
        ...prev,
        activeTimer: { ...prev.activeTimer, elapsedSecondsBeforePause: prev.activeTimer.elapsedSecondsBeforePause + Math.max(0, elapsedSinceStart), running: false },
      };
    });
  }, []);

  const resumeTimer = useCallback(() => {
    setState((prev) => {
      if (!prev.activeTimer || prev.activeTimer.running) return prev;
      return { ...prev, activeTimer: { ...prev.activeTimer, startedAt: new Date().toISOString(), running: true } };
    });
  }, []);

  const submitTimerWork = useCallback(
    (taskId: string, note?: string, submitForReview?: boolean) => {
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const now = new Date().toISOString();
      let totalSecs = 0;
      if (state.activeTimer && state.activeTimer.taskId === taskId) {
        totalSecs =
          state.activeTimer.elapsedSecondsBeforePause +
          (state.activeTimer.running ? Math.floor((Date.now() - new Date(state.activeTimer.startedAt).getTime()) / 1000) : 0);
      }
      const minutes = Math.max(1, Math.round(totalSecs / 60));
      const newEntry: TimeEntry = {
        id: generateId('te'),
        taskId,
        employeeId: state.currentUserId,
        minutes,
        note: note || 'Logged via work timer',
        startedAt: state.activeTimer?.startedAt || now,
        endedAt: now,
        source: 'timer',
      };
      const newActual = Number((task.actualHours + minutes / 60).toFixed(2));
      const nextStatus = submitForReview ? 'under_review' : task.status;
      const nextApproval = submitForReview ? 'awaiting' : task.approvalStatus;
      const act = buildActivity(
        state,
        task,
        submitForReview ? 'content_submitted' : 'time_logged',
        submitForReview ? `Logged ${minutes}m and submitted ${task.code} for review.` : `Logged ${minutes}m of work on ${task.code}.`,
        { comment: note }
      );

      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), {
          actualHours: newActual,
          status: nextStatus,
          approvalStatus: nextApproval,
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`));
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'timeEntries', newEntry.id), {
          taskId,
          employeeId: state.currentUserId,
          createdByUid: authUser.uid,
          minutes,
          note: newEntry.note,
          startedAt: newEntry.startedAt,
          endedAt: newEntry.endedAt,
          source: 'timer',
          createdAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/timeEntries/${newEntry.id}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, actualHours: newActual, status: nextStatus, approvalStatus: nextApproval, updatedAt: now } : t)),
          timeEntries: [newEntry, ...prev.timeEntries],
          activities: [act, ...prev.activities],
        }));
      }
      setState((prev) => ({ ...prev, activeTimer: null }));
      showToast({ title: submitForReview ? 'Work submitted for review' : 'Time logged', variant: 'success' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  const logManualTime = useCallback(
    (taskId: string, minutes: number, note?: string) => {
      if (minutes <= 0) return;
      const task = state.tasks.find((t) => t.id === taskId);
      if (!task) return;
      const now = new Date().toISOString();
      const entry: TimeEntry = {
        id: generateId('te'),
        taskId,
        employeeId: state.currentUserId,
        minutes,
        note: note || 'Manual time entry',
        startedAt: new Date(Date.now() - minutes * 60000).toISOString(),
        endedAt: now,
        source: 'manual',
      };
      const newActual = Number((task.actualHours + minutes / 60).toFixed(2));
      const act = buildActivity(state, task, 'time_logged', `Manually logged ${minutes}m (${(minutes / 60).toFixed(1)}h) on ${task.code}.`, { comment: note });
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'tasks', taskId), { actualHours: newActual, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/tasks/${taskId}`)
        );
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'timeEntries', entry.id), {
          taskId,
          employeeId: state.currentUserId,
          createdByUid: authUser.uid,
          minutes,
          note: entry.note,
          startedAt: entry.startedAt,
          endedAt: entry.endedAt,
          source: 'manual',
          createdAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/timeEntries/${entry.id}`));
        writeActivityFs(act);
      } else {
        setState((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, actualHours: newActual, updatedAt: now } : t)),
          timeEntries: [entry, ...prev.timeEntries],
          activities: [act, ...prev.activities],
        }));
      }
      showToast({ title: `Logged ${minutes} min`, variant: 'success' });
    },
    [state, isLiveMode, authUser, buildActivity, writeActivityFs, showToast]
  );

  // Admin actions
  const addCompany = useCallback(
    (name: string, shortCode: string, color: string, sector: string) => {
      if (!name.trim()) return;
      const id = generateId('comp');
      const code = (shortCode || name.slice(0, 3)).replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'CMP';
      const comp: Company = { id, name: name.trim(), shortCode: code, color: color || '#7661E2', softBg: `${color}18`, sector: sector.trim() || 'Business Operations', createdAt: new Date().toISOString() };
      if (isLiveMode && authUser) {
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'companies', id), {
          name: comp.name,
          shortCode: comp.shortCode,
          color: comp.color,
          softBg: comp.softBg,
          sector: comp.sector,
          archived: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/companies/${id}`));
      } else {
        setState((prev) => ({ ...prev, companies: [...prev.companies, comp] }));
      }
      showToast({ title: `${comp.name} added`, variant: 'success' });
    },
    [isLiveMode, authUser, showToast]
  );

  const renameCompany = useCallback(
    (companyId: string, name: string, sector?: string) => {
      if (isLiveMode && authUser) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID, 'companies', companyId),
          stripUndefined({ name: name.trim(), sector, updatedAt: serverTimestamp() })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/companies/${companyId}`));
      } else {
        setState((prev) => ({
          ...prev,
          companies: prev.companies.map((c) => (c.id === companyId ? { ...c, name: name.trim() || c.name, ...(sector !== undefined ? { sector } : {}) } : c)),
        }));
      }
      showToast({ title: 'Company updated', variant: 'success' });
    },
    [isLiveMode, authUser, showToast]
  );

  const toggleArchiveCompany = useCallback(
    (companyId: string) => {
      const target = state.companies.find((c) => c.id === companyId);
      if (!target) return;
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'companies', companyId), { archived: !target.archived, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/companies/${companyId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          companies: prev.companies.map((c) => (c.id === companyId ? { ...c, archived: !c.archived } : c)),
        }));
      }
    },
    [state.companies, isLiveMode, authUser]
  );

  const addEmployee = useCallback(
    (name: string, email: string, role: UserRole, department: Department, companyIds: string[]) => {
      if (!name.trim()) return;
      const id = generateId('emp');
      const initials = buildInitials(name);
      const palettes = [
        { bg: '#EAE6FD', text: '#4F3BB8' },
        { bg: '#DBEAFE', text: '#1D4ED8' },
        { bg: '#DCFCE7', text: '#15803D' },
        { bg: '#FEF3C7', text: '#B45309' },
        { bg: '#FCE7F3', text: '#BE185D' },
      ];
      const pal = palettes[name.length % palettes.length];
      const defaultPerms = getDefaultPermissionsForRole(role);
      const scoped = isScopedComplianceRole(role);
      const emp: Employee = {
        id,
        name: name.trim(),
        email: email.trim(),
        role,
        department,
        initials,
        avatarBg: pal.bg,
        avatarText: pal.text,
        companyIds: scoped ? companyIds.slice(0, 30) : companyIds.slice(0, 30),
        permissions: defaultPerms,
        accessStatus: 'approved',
      };
      if (isLiveMode && authUser) {
        setDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', id), {
          id,
          name: emp.name.slice(0, 100),
          role: emp.role,
          department: emp.department,
          initials: emp.initials,
          avatarBg: emp.avatarBg,
          avatarText: emp.avatarText,
          companyIds: emp.companyIds.slice(0, 30),
          canApproveFinal: emp.permissions.canApproveFinal,
          canManageUsers: emp.permissions.canManageUsers,
          canManageCompanies: emp.permissions.canManageCompanies,
          canViewAllCompanies: emp.permissions.canViewAllCompanies,
          accessStatus: 'approved',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `workspaces/${WORKSPACE_ID}/members/${id}`));
      } else {
        setState((prev) => ({ ...prev, employees: [...prev.employees, emp] }));
      }
      showToast({ title: `${emp.name} added to team`, variant: 'success' });
    },
    [isLiveMode, authUser, showToast]
  );

  const updateEmployee = useCallback(
    (employeeId: string, patch: Partial<Employee>) => {
      const target = state.employees.find((e) => e.id === employeeId);
      const nextRole = patch.role ?? target?.role;
      const derivedPerms = patch.permissions
        ? {
            ...patch.permissions,
            canViewAllCompanies:
              nextRole && isScopedComplianceRole(nextRole) ? false : patch.permissions.canViewAllCompanies,
          }
        : patch.role
          ? getDefaultPermissionsForRole(patch.role)
          : undefined;

      if (isLiveMode && authUser) {
        const fsPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (patch.name !== undefined) fsPatch.name = patch.name;
        if (patch.role !== undefined) fsPatch.role = patch.role;
        if (patch.department !== undefined) fsPatch.department = patch.department;
        if (patch.companyIds !== undefined) fsPatch.companyIds = patch.companyIds.slice(0, 30);
        if (patch.accessStatus !== undefined) fsPatch.accessStatus = patch.accessStatus;
        if (patch.weeklyCapacityHours !== undefined) {
          fsPatch.weeklyCapacityHours = Math.max(1, Math.min(120, Math.round(patch.weeklyCapacityHours)));
        }
        if (derivedPerms) {
          fsPatch.canApproveFinal = derivedPerms.canApproveFinal;
          fsPatch.canManageUsers = derivedPerms.canManageUsers;
          fsPatch.canManageCompanies = derivedPerms.canManageCompanies;
          fsPatch.canViewAllCompanies = derivedPerms.canViewAllCompanies;
        }
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', employeeId), fsPatch).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/members/${employeeId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === employeeId
              ? { ...e, ...patch, ...(derivedPerms ? { permissions: derivedPerms } : {}) }
              : e
          ),
        }));
      }
      showToast({ title: 'Employee profile updated', variant: 'success' });
    },
    [state.employees, isLiveMode, authUser, showToast]
  );

  const approveMemberRequest = useCallback(
    (memberId: string, role: UserRole, department: Department, companyIds: string[]) => {
      const target = state.employees.find((e) => e.id === memberId);
      const perms = getDefaultPermissionsForRole(role);
      const scoped = isScopedComplianceRole(role);
      const finalCompanies = scoped
        ? companyIds.slice(0, 30)
        : state.companies.filter((c) => !c.archived).map((c) => c.id).slice(0, 30);

      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', memberId), {
          accessStatus: 'approved',
          role,
          department,
          companyIds: finalCompanies,
          canApproveFinal: perms.canApproveFinal,
          canManageUsers: perms.canManageUsers,
          canManageCompanies: perms.canManageCompanies,
          canViewAllCompanies: perms.canViewAllCompanies,
          approvedById: authUser.uid,
          updatedAt: serverTimestamp(),
        }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/members/${memberId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === memberId
              ? {
                  ...e,
                  accessStatus: 'approved',
                  role,
                  department,
                  companyIds: finalCompanies,
                  permissions: perms,
                  approvedById: currentUser.id,
                }
              : e
          ),
        }));
      }
      showToast({
        title: `${target?.name || 'Member'} approved`,
        description: `Assigned as ${role}${scoped ? ` (${finalCompanies.length} company)` : ' (All companies)'}.`,
        variant: 'success',
      });
    },
    [state.employees, state.companies, isLiveMode, authUser, currentUser.id, showToast]
  );

  const rejectMemberRequest = useCallback(
    (memberId: string) => {
      const target = state.employees.find((e) => e.id === memberId);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', memberId), {
          accessStatus: 'rejected',
          companyIds: [],
          canApproveFinal: false,
          canManageUsers: false,
          canManageCompanies: false,
          canViewAllCompanies: false,
          updatedAt: serverTimestamp(),
        }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/members/${memberId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          employees: prev.employees.map((e) =>
            e.id === memberId ? { ...e, accessStatus: 'rejected', companyIds: [] } : e
          ),
        }));
      }
      showToast({ title: `Access declined for ${target?.name || 'request'}`, variant: 'info' });
    },
    [state.employees, isLiveMode, authUser, showToast]
  );

  const removeMember = useCallback(
    async (memberId: string): Promise<boolean> => {
      const target = state.employees.find((e) => e.id === memberId);
      if (!target) return false;

      if (memberId === currentUser.id || (authUser && memberId === authUser.uid)) {
        showToast({
          title: 'Cannot remove yourself',
          description: 'You cannot delete your own active account and access.',
          variant: 'warning',
        });
        return false;
      }

      const actorIsAdmin =
        currentUser.role === 'Director' ||
        authUser?.email === BOOTSTRAPPED_ADMIN_EMAIL ||
        currentUser.permissions.canManageCompanies;
      if (target.role === 'Director' && !actorIsAdmin) {
        showToast({
          title: 'Permission required',
          description: 'Only a Director or Administrator can remove a Director account.',
          variant: 'error',
        });
        return false;
      }

      if (isLiveMode && authUser) {
        try {
          await deleteDoc(doc(db, 'workspaces', WORKSPACE_ID, 'members', memberId));
        } catch (e) {
          handleFirestoreError(e, OperationType.DELETE, `workspaces/${WORKSPACE_ID}/members/${memberId}`);
          showToast({
            title: 'Could not remove member',
            description: 'You may not have permission to delete this profile.',
            variant: 'error',
          });
          return false;
        }
      }

      setState((prev) => ({
        ...prev,
        employees: prev.employees.filter((e) => e.id !== memberId),
      }));

      showToast({
        title: `${target.name} removed`,
        description: 'Their profile and workspace access have been deleted.',
        variant: 'info',
      });
      return true;
    },
    [state.employees, currentUser, isLiveMode, authUser, showToast]
  );

  const addCategory = useCallback(
    (category: string) => {
      const trimmed = category.trim();
      if (!trimmed) return;
      if (state.categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return;
      const next = [...state.categories, trimmed].slice(0, 40);
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID), { categories: next, updatedAt: serverTimestamp() }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}`)
        );
      } else {
        setState((prev) => ({ ...prev, categories: next }));
      }
      showToast({ title: `Category "${trimmed}" added`, variant: 'success' });
    },
    [state.categories, isLiveMode, authUser, showToast]
  );

  const markNotificationRead = useCallback(
    (notificationId: string) => {
      if (isLiveMode && authUser) {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'notifications', notificationId), { read: true }).catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}/notifications/${notificationId}`)
        );
      } else {
        setState((prev) => ({
          ...prev,
          notifications: prev.notifications.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
        }));
      }
    },
    [isLiveMode, authUser]
  );

  const markAllNotificationsRead = useCallback(() => {
    if (isLiveMode && authUser) {
      const unread = state.notifications.filter((n) => n.recipientId === currentUser.id && !n.read);
      unread.forEach((n) => {
        updateDoc(doc(db, 'workspaces', WORKSPACE_ID, 'notifications', n.id), { read: true }).catch(() => {});
      });
    } else {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.recipientId === prev.currentUserId ? { ...n, read: true } : n)),
      }));
    }
  }, [isLiveMode, authUser, state.notifications, currentUser.id]);

  const switchCurrentUser = useCallback(
    (employeeId: string) => {
      const emp = state.employees.find((e) => e.id === employeeId);
      if (!emp) return;
      setState((prev) => ({ ...prev, currentUserId: employeeId }));
      showToast({ title: `Viewing as ${emp.name}`, description: emp.role, variant: 'info' });
    },
    [state.employees, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
      if (isLiveMode && authUser && (patch.timezone || patch.stalledApprovalHours !== undefined)) {
        updateDoc(
          doc(db, 'workspaces', WORKSPACE_ID),
          stripUndefined({ timezone: patch.timezone, stalledApprovalHours: patch.stalledApprovalHours, updatedAt: serverTimestamp() })
        ).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `workspaces/${WORKSPACE_ID}`));
      }
    },
    [isLiveMode, authUser]
  );

  const resetDemoData = useCallback(() => {
    setState(createInitialSeedState());
    showToast({ title: 'Sample data reset', description: 'All six companies restored to default demo state.', variant: 'info' });
  }, [showToast]);

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      currentUser,
      authUser,
      authReady,
      authError,
      isLiveMode,
      isDemoMode,
      workspaceNeedsSetup,
      workspaceLoading,
      currentMemberStatus,
      myRequestNote,
      toasts,
      dismissToast,
      showToast,
      signInWithGoogle,
      signOutUser,
      enterDemoMode,
      exitDemoMode,
      initializeWorkspace,
      updateMyAccessRequestNote,
      calendarConnected,
      calendarAutoSync: calendarPrefs.autoSync,
      calendarSyncScope: calendarPrefs.scope,
      calendarSyncing,
      calendarLastSyncedAt: calendarPrefs.lastSyncedAt,
      calendarNeedsReconnect,
      enableCalendarAutoSync,
      disableCalendarAutoSync,
      setCalendarSyncScope,
      reconnectGoogleCalendar,
      markCalendarSynced,
      notifyCalendarConnected,
      getEmployee,
      getCompany,
      createTask,
      updateTask,
      moveTaskStatus,
      handoverTask,
      reviewTask,
      bulkApproveTasks,
      bulkRequestChangesTasks,
      nudgeTaskReviewer,
      escalateOverdueApprovals,
      archiveTask,
      restoreTask,
      duplicateTask,
      saveTaskAsTemplate,
      deleteTaskTemplate,
      toggleTaskBlocker,
      addSubtask,
      updateSubtask,
      updateSubtaskStatus,
      deleteSubtask,
      addSubtaskComment,
      addComment,
      togglePinComment,
      markCommentsRead,
      bulkUpdateTasks,
      saveFilterView,
      deleteFilterView,
      addAttachment,
      createWorkflowTemplate,
      updateWorkflowTemplate,
      deleteWorkflowTemplate,
      createRecurringRule,
      updateRecurringRule,
      deleteRecurringRule,
      generateDueRecurringTasks,
      startTimer,
      pauseTimer,
      resumeTimer,
      submitTimerWork,
      logManualTime,
      addCompany,
      renameCompany,
      toggleArchiveCompany,
      addEmployee,
      updateEmployee,
      approveMemberRequest,
      rejectMemberRequest,
      removeMember,
      addCategory,
      markNotificationRead,
      markAllNotificationsRead,
      switchCurrentUser,
      updateSettings,
      resetDemoData,
    }),
    [
      state, currentUser, authUser, authReady, authError, isLiveMode, isDemoMode, workspaceNeedsSetup, workspaceLoading,
      currentMemberStatus, myRequestNote,
      calendarConnected, calendarPrefs.autoSync, calendarPrefs.scope, calendarSyncing, calendarPrefs.lastSyncedAt, calendarNeedsReconnect,
      enableCalendarAutoSync, disableCalendarAutoSync, setCalendarSyncScope, reconnectGoogleCalendar, markCalendarSynced, notifyCalendarConnected,
      toasts, dismissToast, showToast, signInWithGoogle, signOutUser, enterDemoMode, exitDemoMode, initializeWorkspace, updateMyAccessRequestNote,
      getEmployee, getCompany, createTask, updateTask, moveTaskStatus, handoverTask, reviewTask, bulkApproveTasks, bulkRequestChangesTasks,
      nudgeTaskReviewer, escalateOverdueApprovals, archiveTask, restoreTask, duplicateTask, saveTaskAsTemplate, deleteTaskTemplate, toggleTaskBlocker,
      addSubtask, updateSubtask, updateSubtaskStatus, deleteSubtask, addSubtaskComment, addComment, togglePinComment,
      markCommentsRead, bulkUpdateTasks, saveFilterView, deleteFilterView, addAttachment,
      createWorkflowTemplate, updateWorkflowTemplate, deleteWorkflowTemplate, createRecurringRule, updateRecurringRule,
      deleteRecurringRule, generateDueRecurringTasks, startTimer, pauseTimer, resumeTimer, submitTimerWork, logManualTime,
      addCompany, renameCompany, toggleArchiveCompany, addEmployee, updateEmployee, approveMemberRequest, rejectMemberRequest, removeMember, addCategory, markNotificationRead,
      markAllNotificationsRead, switchCurrentUser, updateSettings, resetDemoData,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}

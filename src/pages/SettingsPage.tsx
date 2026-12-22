import React, { useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Database,
  GitBranch,
  LogOut,
  PauseCircle,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Shield,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Department,
  RecurrenceFrequency,
  TaskPriority,
  TaskStatus,
  UserRole,
  WorkflowStage,
  WorkflowTemplate,
} from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  DEPARTMENTS,
  formatDateTime,
  FREQUENCY_LABELS,
  generateId,
  getTodayDateKey,
  ROLES,
  isManagerOrDirector,
  isScopedComplianceRole,
  sortCompanies,
  STATUS_META,
  STATUS_ORDER,
  TIMEZONES,
} from '@/src/lib/utils';
import { Avatar, CompanyMark } from '@/src/components/ui/Primitives';
import { AccessManagementPanel } from '@/src/components/team/AccessManagementPanel';

export function SettingsPage() {
  const {
    state,
    currentUser,
    authUser,
    isLiveMode,
    isDemoMode,
    signOutUser,
    exitDemoMode,
    updateSettings,
    addCompany,
    renameCompany,
    toggleArchiveCompany,
    addEmployee,
    updateEmployee,
    removeMember,
    addCategory,
    createWorkflowTemplate,
    updateWorkflowTemplate,
    deleteWorkflowTemplate,
    createRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    generateDueRecurringTasks,
    resetDemoData,
    showToast,
    calendarConnected,
    calendarAutoSync,
    calendarSyncScope,
    calendarSyncing,
    calendarLastSyncedAt,
    calendarNeedsReconnect,
    enableCalendarAutoSync,
    disableCalendarAutoSync,
    setCalendarSyncScope,
    reconnectGoogleCalendar,
  } = useStore();

  const [tab, setTab] = useState<'general' | 'companies' | 'team' | 'workflows' | 'recurring'>('general');

  // New company form
  const [compName, setCompName] = useState('');
  const [compCode, setCompCode] = useState('');
  const [compSector, setCompSector] = useState('');
  const [compColor, setCompColor] = useState('#7661E2');
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [editingCompanyName, setEditingCompanyName] = useState('');

  // New employee form
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empRole, setEmpRole] = useState<UserRole>('Content Writer');
  const [empDept, setEmpDept] = useState<Department>('Content & Editorial');
  const [expandedEmpId, setExpandedEmpId] = useState<string | null>(null);
  const [confirmRemoveEmpId, setConfirmRemoveEmpId] = useState<string | null>(null);
  const canManageTeam = isManagerOrDirector(currentUser);
  const actorCanRemoveDirector =
    currentUser.role === 'Director' ||
    authUser?.email === 'vprajapati@northvale.ae' ||
    currentUser.permissions.canManageCompanies;

  // Custom category form
  const [newCategory, setNewCategory] = useState('');

  // Workflow Template Builder state
  const [wfEditingId, setWfEditingId] = useState<string | null>(null);
  const [wfFormOpen, setWfFormOpen] = useState(false);
  const [wfName, setWfName] = useState('');
  const [wfDesc, setWfDesc] = useState('');
  const [wfCategory, setWfCategory] = useState(state.categories[0] || 'General Tasks');
  const [wfStages, setWfStages] = useState<WorkflowStage[]>([
    { id: generateId('st'), name: 'Drafting', defaultRole: 'Content Writer', statusMapping: 'content_writing', requiresApproval: false },
    { id: generateId('st'), name: 'Review', defaultRole: 'Director', statusMapping: 'final_approval_pending', requiresApproval: true },
  ]);

  // Recurring Rules Builder state
  const todayKey = getTodayDateKey(state.settings.timezone);
  const [recFormOpen, setRecFormOpen] = useState(false);
  const [recTitle, setRecTitle] = useState('');
  const [recCompanyId, setRecCompanyId] = useState(state.companies.find((c) => !c.archived)?.id || '');
  const [recDept, setRecDept] = useState<Department>('Finance & Compliance');
  const [recCategory, setRecCategory] = useState(state.categories[0] || 'Compliance');
  const [recBriefing, setRecBriefing] = useState('');
  const [recAssigneeId, setRecAssigneeId] = useState(currentUser.id);
  const [recReviewerId, setRecReviewerId] = useState(state.employees.find((e) => e.permissions.canApproveFinal)?.id || '');
  const [recPriority, setRecPriority] = useState<TaskPriority>('medium');
  const [recFrequency, setRecFrequency] = useState<RecurrenceFrequency>('monthly');
  const [recNextDue, setRecNextDue] = useState(todayKey);
  const [recHours, setRecHours] = useState(2);
  const [recWorkflowId, setRecWorkflowId] = useState('');
  const [recRequiresApproval, setRecRequiresApproval] = useState(true);

  const handleAddCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!compName.trim()) return;
    addCompany(compName, compCode, compColor, compSector);
    setCompName('');
    setCompCode('');
    setCompSector('');
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    const scoped = isScopedComplianceRole(empRole);
    const activeSorted = sortCompanies(state.companies.filter((c) => !c.archived));
    addEmployee(
      empName,
      empEmail,
      empRole,
      empDept,
      scoped ? (activeSorted[0] ? [activeSorted[0].id] : []) : activeSorted.map((c) => c.id)
    );
    setEmpName('');
    setEmpEmail('');
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategory.trim()) return;
    addCategory(newCategory);
    setNewCategory('');
  };

  const openNewWorkflow = () => {
    setWfEditingId(null);
    setWfName('');
    setWfDesc('');
    setWfCategory(state.categories[0] || 'General Tasks');
    setWfStages([
      { id: generateId('st'), name: 'Drafting', defaultRole: 'Content Writer', statusMapping: 'content_writing', requiresApproval: false },
      { id: generateId('st'), name: 'Review & Approval', defaultRole: 'Director', statusMapping: 'final_approval_pending', requiresApproval: true },
    ]);
    setWfFormOpen(true);
  };

  const openEditWorkflow = (tpl: WorkflowTemplate) => {
    setWfEditingId(tpl.id);
    setWfName(tpl.name);
    setWfDesc(tpl.description);
    setWfCategory(tpl.category);
    setWfStages(tpl.stages.map((s) => ({ ...s })));
    setWfFormOpen(true);
  };

  const handleSaveWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanStages = wfStages.filter((s) => s.name.trim());
    if (!wfName.trim() || cleanStages.length === 0) return;
    if (wfEditingId) {
      updateWorkflowTemplate(wfEditingId, {
        name: wfName.trim(),
        description: wfDesc.trim(),
        category: wfCategory,
        stages: cleanStages,
      });
    } else {
      createWorkflowTemplate(wfName.trim(), wfDesc.trim(), wfCategory, cleanStages);
    }
    setWfFormOpen(false);
    setWfEditingId(null);
  };

  const moveStage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= wfStages.length) return;
    const copy = [...wfStages];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    setWfStages(copy);
  };

  const handleCreateRecurring = (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim() || !recCompanyId) return;
    createRecurringRule({
      title: recTitle.trim(),
      companyId: recCompanyId,
      department: recDept,
      category: recCategory,
      briefing: recBriefing.trim(),
      assignedToId: recAssigneeId,
      reviewerId: recReviewerId || undefined,
      priority: recPriority,
      frequency: recFrequency,
      nextDueDate: recNextDue,
      estimatedHours: Number(recHours) || 2,
      workflowTemplateId: recWorkflowId || undefined,
      requiresFinalApproval: recRequiresApproval,
    });
    setRecTitle('');
    setRecBriefing('');
    setRecFormOpen(false);
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 lg:px-8">
      <div>
        <h2 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
          Settings
        </h2>
        <p className="mt-1 text-xs text-[#8A909E]">
          Manage timezone, approval SLA escalation threshold, workflow templates, recurring schedules, companies, and team permissions.
        </p>
      </div>

      {/* Underline Tabs */}
      <div className="flex flex-wrap items-center gap-5 border-b border-[#ECEEF2] dark:border-[#1B1D24]">
        {[
          { id: 'general', label: 'General & Categories', icon: Tag },
          { id: 'workflows', label: 'Workflow Templates', icon: GitBranch },
          { id: 'recurring', label: 'Recurring Tasks', icon: Repeat },
          { id: 'companies', label: 'Companies', icon: Building2 },
          { id: 'team', label: 'Team & Permissions', icon: Users },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'text-[#14151A] dark:text-[#EDEEF2]'
                  : 'text-[#8A909E] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {active && <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#14151A] dark:bg-[#EDEEF2]" />}
            </button>
          );
        })}
      </div>

      {/* GENERAL TAB */}
      {tab === 'general' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Preferences */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 space-y-4 dark:border-[#1B1D24] dark:bg-[#111216]">
            <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">Display, Timezone &amp; SLA Alerts</h3>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Default Timezone</span>
              <select
                value={state.settings.timezone}
                onChange={(e) => updateSettings({ timezone: e.target.value })}
                className="w-full rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-3 py-2 text-xs focus:border-[#624CD4] focus:outline-none dark:border-[#1F222C] dark:bg-[#0C0D10] dark:text-[#EDEEF2]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">
                Approval SLA &amp; auto-escalation threshold (hours)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={state.settings.stalledApprovalHours || 2}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(168, Number(e.target.value) || 2));
                    updateSettings({ stalledApprovalHours: val });
                  }}
                  className="w-24 rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] px-3 py-2 text-xs tabular-nums focus:border-[#624CD4] focus:outline-none dark:border-[#1F222C] dark:bg-[#0C0D10] dark:text-[#EDEEF2]"
                />
                <span className="text-[11px] text-[#7B8396]">
                  Flagged in Director&apos;s Daily Summary when a review waits longer.
                </span>
              </div>
            </label>

            <div className="flex items-center justify-between pt-2">
              <div>
                <p className="text-xs font-medium text-[#171923] dark:text-[#EEF0F4]">Appearance</p>
                <p className="text-[11px] text-[#7B8396]">Light mode default with optional dark mode</p>
              </div>
              <div className="flex rounded-lg bg-[#EEF0F5] p-1 dark:bg-[#1E2230]">
                {(['light', 'dark'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateSettings({ theme: mode })}
                    className={`rounded-md px-3 py-1 text-xs font-semibold capitalize cursor-pointer ${
                      state.settings.theme === mode
                        ? 'bg-white text-[#171923] shadow-xs dark:bg-[#2B3144] dark:text-white'
                        : 'text-[#647087]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Firestore / Demo Mode card */}
          {isLiveMode ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-5 space-y-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                <Database className="h-4 w-4" />
                <h3 className="font-display text-sm font-bold">Live Cloud Firestore Connected</h3>
              </div>
              <p className="text-xs leading-relaxed text-emerald-900/85 dark:text-emerald-200/85">
                Signed in as <strong>{authUser?.email}</strong>. All companies, tasks, workflow templates, recurring rules, approvals, and activity history sync in real time with Cloud Firestore.
              </p>
              <button
                onClick={signOutUser}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-[#1B1F2C] dark:text-emerald-200 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 space-y-3 dark:border-amber-500/30 dark:bg-amber-500/10">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <Database className="h-4 w-4" />
                <h3 className="font-display text-sm font-bold">Demo Mode (Local Persistent Storage)</h3>
              </div>
              <p className="text-xs leading-relaxed text-amber-900/80 dark:text-amber-200/85">
                You are exploring realistic sample data saved locally in your browser. Sign in with Google to switch to the live multi-user Cloud Firestore workspace.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={exitDemoMode}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                >
                  Sign in for live database
                </button>
                {isDemoMode && (
                  <button
                    onClick={resetDemoData}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-[#1B1F2C] dark:text-amber-200 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Reset sample data
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Google Calendar Auto-Sync */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 lg:col-span-2 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-[#624CD4] dark:text-[#A99BF7]" />
                  <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                    Google Calendar Auto-Sync
                  </h3>
                  {!isLiveMode || isDemoMode ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#647087] dark:bg-[#1D202A] dark:text-[#9AA3B5]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#9AA3B5]" />
                      Demo mode
                    </span>
                  ) : calendarAutoSync && calendarConnected ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      <span className={`h-1.5 w-1.5 rounded-full bg-emerald-500 ${calendarSyncing ? 'animate-pulse' : ''}`} />
                      {calendarSyncing ? 'Syncing changes…' : 'Connected · Auto-sync active'}
                    </span>
                  ) : calendarAutoSync && (calendarNeedsReconnect || !calendarConnected) ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      Reconnect needed
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3F4F6] px-2.5 py-0.5 text-[11px] font-medium text-[#647087] dark:bg-[#1D202A] dark:text-[#9AA3B5]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#9AA3B5]" />
                      Manual sync only
                    </span>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[#647087] dark:text-[#9AA3B5]">
                  Automatically create, update, reschedule, complete (marked with ✓), or remove task deadlines in your Google Calendar whenever changes are saved.
                  {calendarAutoSync && !calendarConnected && isLiveMode && !isDemoMode && (
                    <span className="block mt-1 text-amber-700 dark:text-amber-300">
                      Access stays in memory for security — click Reconnect once after a page refresh to resume syncing.
                    </span>
                  )}
                </p>
                {calendarLastSyncedAt && (
                  <p className="text-[11px] text-[#8A909E] tabular-nums">
                    Last synced {formatDateTime(calendarLastSyncedAt, state.settings.timezone)}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isLiveMode && !isDemoMode ? (
                  <>
                    {calendarAutoSync && (calendarNeedsReconnect || !calendarConnected) && (
                      <button
                        type="button"
                        disabled={calendarSyncing}
                        onClick={() => void reconnectGoogleCalendar()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${calendarSyncing ? 'animate-spin' : ''}`} />
                        Reconnect
                      </button>
                    )}
                    {calendarAutoSync ? (
                      <button
                        type="button"
                        onClick={disableCalendarAutoSync}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#4B5565] hover:bg-[#FAFAFB] dark:border-[#242938] dark:bg-[#171922] dark:text-[#CBD5E1] cursor-pointer"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        Pause auto-sync
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={calendarSyncing}
                        onClick={() => void enableCalendarAutoSync(calendarSyncScope, true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2A2D37] disabled:opacity-60 dark:bg-[#EDEEF2] dark:text-[#14151A] dark:hover:bg-white cursor-pointer"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${calendarSyncing ? 'animate-spin' : ''}`} />
                        Enable auto-sync
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={exitDemoMode}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3.5 py-2 text-xs font-semibold text-[#14151A] hover:bg-[#FAFAFB] dark:border-[#242938] dark:bg-[#171922] dark:text-[#EDEEF2] cursor-pointer"
                  >
                    Sign in to connect
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F2F6] pt-4 dark:border-[#1B1D24]">
              <div>
                <p className="text-xs font-medium text-[#14151A] dark:text-[#EDEEF2]">Sync scope</p>
                <p className="text-[11px] text-[#8A909E]">Choose which task deadlines mirror to your calendar.</p>
              </div>
              <div className="flex rounded-lg bg-[#F3F4F6] p-1 dark:bg-[#1A1D26]">
                {[
                  { id: 'my_tasks' as const, label: 'My tasks only' },
                  { id: 'all_accessible' as const, label: 'All accessible tasks' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCalendarSyncScope(opt.id)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      calendarSyncScope === opt.id
                        ? 'bg-white text-[#14151A] shadow-xs dark:bg-[#2B3144] dark:text-white'
                        : 'text-[#647087] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Custom categories */}
          <div className="rounded-xl border border-[#E6E7EF] bg-white p-5 lg:col-span-2 dark:border-[#242938] dark:bg-[#151821]">
            <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Task Categories</h3>
            <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">
              Create custom categories available across all task creation forms and filters.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {state.categories.map((cat) => (
                <span
                  key={cat}
                  className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-1 text-xs font-medium text-[#334155] dark:border-[#262B3A] dark:bg-[#1A1E29] dark:text-[#CBD5E1]"
                >
                  {cat}
                </span>
              ))}
            </div>
            <form onSubmit={handleAddCategory} className="mt-4 flex gap-2 max-w-md">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Add new category (e.g. Investor Relations)"
                className="flex-1 rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* WORKFLOW TEMPLATE BUILDER TAB */}
      {tab === 'workflows' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                Custom Workflow Templates &amp; Auto-Routing
              </h3>
              <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
                Define multi-stage pipelines with default roles so tasks automatically route to the next owner on handover.
              </p>
            </div>
            <button
              onClick={openNewWorkflow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> New workflow template
            </button>
          </div>

          {wfFormOpen && (
            <form
              onSubmit={handleSaveWorkflow}
              className="rounded-xl border border-[#D3CCF8] bg-[#F8F6FF] p-5 space-y-4 dark:border-[#7661E2]/40 dark:bg-[#191D2A]"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                  {wfEditingId ? 'Edit Workflow Template' : 'Create Workflow Template'}
                </h4>
                <button
                  type="button"
                  onClick={() => setWfFormOpen(false)}
                  className="rounded p-1 text-[#7B8396] hover:bg-white dark:hover:bg-[#232838] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={wfName}
                  onChange={(e) => setWfName(e.target.value)}
                  placeholder="Template name (e.g. Board Filing)"
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#141720]"
                />
                <select
                  value={wfCategory}
                  onChange={(e) => setWfCategory(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {state.categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={wfDesc}
                  onChange={(e) => setWfDesc(e.target.value)}
                  placeholder="Short description..."
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#141720]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">Pipeline Stages (in order)</p>
                  <button
                    type="button"
                    onClick={() =>
                      setWfStages((prev) => [
                        ...prev,
                        { id: generateId('st'), name: '', defaultRole: 'Operations Associate', statusMapping: 'in_progress', requiresApproval: false },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#624CD4] hover:underline cursor-pointer dark:text-[#B7A9FA]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add stage
                  </button>
                </div>

                {wfStages.map((st, idx) => (
                  <div
                    key={st.id}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-[#E2E4ED] bg-white p-2.5 sm:grid-cols-12 sm:items-center dark:border-[#2A3042] dark:bg-[#141720]"
                  >
                    <input
                      type="text"
                      required
                      value={st.name}
                      onChange={(e) =>
                        setWfStages((prev) => prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)))
                      }
                      placeholder={`Stage ${idx + 1} name`}
                      className="sm:col-span-3 rounded-md border border-[#E2E4ED] bg-[#FAFBFD] px-2.5 py-1.5 text-xs dark:border-[#2C3346] dark:bg-[#1B1F2C]"
                    />
                    <select
                      value={st.defaultRole || ''}
                      onChange={(e) =>
                        setWfStages((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, defaultRole: (e.target.value || undefined) as UserRole | undefined } : x))
                        )
                      }
                      className="sm:col-span-3 rounded-md border border-[#E2E4ED] bg-[#FAFBFD] px-2 py-1.5 text-xs dark:border-[#2C3346] dark:bg-[#1B1F2C]"
                    >
                      <option value="">Any role</option>
                      {ROLES.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <select
                      value={st.statusMapping}
                      onChange={(e) =>
                        setWfStages((prev) => prev.map((x, i) => (i === idx ? { ...x, statusMapping: e.target.value as TaskStatus } : x)))
                      }
                      className="sm:col-span-3 rounded-md border border-[#E2E4ED] bg-[#FAFBFD] px-2 py-1.5 text-xs dark:border-[#2C3346] dark:bg-[#1B1F2C]"
                    >
                      {STATUS_ORDER.map((s) => (
                        <option key={s} value={s}>{STATUS_META[s].label}</option>
                      ))}
                    </select>
                    <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-[11px] text-[#4B5565] dark:text-[#CBD5E1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={st.requiresApproval}
                        onChange={(e) =>
                          setWfStages((prev) => prev.map((x, i) => (i === idx ? { ...x, requiresApproval: e.target.checked } : x)))
                        }
                        className="h-3.5 w-3.5 accent-[#624CD4]"
                      />
                      Approval
                    </label>
                    <div className="sm:col-span-1 flex items-center justify-end gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveStage(idx, -1)}
                        disabled={idx === 0}
                        className="rounded p-1 text-[#7B8396] hover:bg-[#F3F4F8] disabled:opacity-30 cursor-pointer"
                        title="Move up"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveStage(idx, 1)}
                        disabled={idx === wfStages.length - 1}
                        className="rounded p-1 text-[#7B8396] hover:bg-[#F3F4F8] disabled:opacity-30 cursor-pointer"
                        title="Move down"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setWfStages((prev) => prev.filter((_, i) => i !== idx))}
                        disabled={wfStages.length <= 1}
                        className="rounded p-1 text-[#7B8396] hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                        title="Remove stage"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWfFormOpen(false)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3.5 py-2 text-xs font-medium text-[#4B5565] dark:border-[#2A3042] dark:bg-[#141720] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#624CD4] px-4 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                >
                  {wfEditingId ? 'Save changes' : 'Create template'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {state.workflowTemplates.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-[#E6E7EF] bg-white p-5 dark:border-[#242938] dark:bg-[#151821]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">{tpl.name}</h3>
                    <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">{tpl.description || 'Custom multi-stage pipeline.'}</p>
                    <p className="mt-1 text-[11px] font-medium text-[#624CD4] dark:text-[#B7A9FA]">{tpl.category}</p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditWorkflow(tpl)}
                      className="rounded-lg p-1.5 text-[#7B8396] hover:bg-[#F4F2FE] hover:text-[#624CD4] dark:hover:bg-[#1F2433] cursor-pointer"
                      title="Edit template"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteWorkflowTemplate(tpl.id)}
                      className="rounded-lg p-1.5 text-[#7B8396] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 cursor-pointer"
                      title="Delete template"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {tpl.stages.map((st, idx) => (
                    <React.Fragment key={st.id}>
                      <span
                        className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                          st.requiresApproval
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300'
                            : 'border-[#E6E7EF] bg-[#FAFBFD] text-[#334155] dark:border-[#262B3A] dark:bg-[#1A1E29] dark:text-[#CBD5E1]'
                        }`}
                        title={st.defaultRole ? `Auto-routes to: ${st.defaultRole}` : undefined}
                      >
                        {st.name}
                        {st.defaultRole && (
                          <span className="ml-1 text-[10px] opacity-65">({st.defaultRole.split(' ')[0]})</span>
                        )}
                      </span>
                      {idx < tpl.stages.length - 1 && <span className="text-[#9AA2B5] text-xs">→</span>}
                    </React.Fragment>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* RECURRING TASKS TAB */}
      {tab === 'recurring' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                Recurring Compliance &amp; Social Calendar Rules
              </h3>
              <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
                Schedule repeating GST filings, board packs, payroll reviews, and social media calendars.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const count = generateDueRecurringTasks();
                  if (count === 0) {
                    showToast({
                      title: 'All caught up',
                      description: 'No active recurring rules are due on or before today.',
                      variant: 'info',
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4ED] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:bg-[#151821] dark:text-[#CBD5E1] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 text-emerald-600" />
                Generate due tasks now
              </button>
              <button
                type="button"
                onClick={() => setRecFormOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" /> New recurring rule
              </button>
            </div>
          </div>

          {recFormOpen && (
            <form
              onSubmit={handleCreateRecurring}
              className="rounded-xl border border-[#D3CCF8] bg-[#F8F6FF] p-5 space-y-3 dark:border-[#7661E2]/40 dark:bg-[#191D2A]"
            >
              <h4 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">New Recurring Rule</h4>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Rule title (e.g. Monthly GST Filing)"
                  className="sm:col-span-2 rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                />
                <select
                  value={recCompanyId}
                  onChange={(e) => setRecCompanyId(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {sortCompanies(state.companies.filter((c) => !c.archived)).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={recFrequency}
                  onChange={(e) => setRecFrequency(e.target.value as RecurrenceFrequency)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {Object.entries(FREQUENCY_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <input
                  type="date"
                  required
                  value={recNextDue}
                  onChange={(e) => setRecNextDue(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs tabular-nums dark:border-[#2A3042] dark:bg-[#141720]"
                />
                <select
                  value={recPriority}
                  onChange={(e) => setRecPriority(e.target.value as TaskPriority)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  <option value="low">Low priority</option>
                  <option value="medium">Medium priority</option>
                  <option value="high">High priority</option>
                  <option value="urgent">Urgent priority</option>
                </select>
                <select
                  value={recDept}
                  onChange={(e) => setRecDept(e.target.value as Department)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {DEPARTMENTS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <select
                  value={recCategory}
                  onChange={(e) => setRecCategory(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {state.categories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                <select
                  value={recAssigneeId}
                  onChange={(e) => setRecAssigneeId(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  {state.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                  ))}
                </select>
                <select
                  value={recReviewerId}
                  onChange={(e) => setRecReviewerId(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  <option value="">No reviewer</option>
                  {state.employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>Reviewer: {emp.name}</option>
                  ))}
                </select>
                <select
                  value={recWorkflowId}
                  onChange={(e) => setRecWorkflowId(e.target.value)}
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
                >
                  <option value="">No workflow pipeline</option>
                  {state.workflowTemplates.map((wf) => (
                    <option key={wf.id} value={wf.id}>{wf.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={recHours}
                  onChange={(e) => setRecHours(Number(e.target.value))}
                  placeholder="Est. hours"
                  className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs tabular-nums dark:border-[#2A3042] dark:bg-[#141720]"
                />
              </div>
              <textarea
                rows={2}
                value={recBriefing}
                onChange={(e) => setRecBriefing(e.target.value)}
                placeholder="Standard checklist or briefing for every generated task..."
                className="w-full rounded-lg border border-[#E2E4ED] bg-white px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#141720]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recRequiresApproval}
                    onChange={(e) => setRecRequiresApproval(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#624CD4]"
                  />
                  Require final approval before completion
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRecFormOpen(false)}
                    className="rounded-lg border border-[#E2E4ED] bg-white px-3.5 py-1.5 text-xs font-medium text-[#4B5565] dark:border-[#2A3042] dark:bg-[#141720] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#624CD4] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                  >
                    Save recurring rule
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
            {state.recurringRules.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#7B8396]">
                No recurring rules configured yet. Click &ldquo;New recurring rule&rdquo; to automate compliance or social calendars.
              </div>
            ) : (
              <div className="divide-y divide-[#F1F2F7] dark:divide-[#212533]">
                {state.recurringRules.map((rule) => {
                  const comp = state.companies.find((c) => c.id === rule.companyId);
                  const assignee = state.employees.find((e) => e.id === rule.assignedToId);
                  const isDue = rule.active && rule.nextDueDate <= todayKey;
                  return (
                    <div key={rule.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <CompanyMark company={comp} size="sm" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className={`text-xs font-bold truncate ${rule.active ? 'text-[#171923] dark:text-[#EEF0F4]' : 'text-[#8B93A7] line-through'}`}>
                              {rule.title}
                            </p>
                            <span className="rounded-md bg-[#F4F2FE] px-1.5 py-0.5 text-[10px] font-semibold text-[#4F3BB8] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]">
                              {FREQUENCY_LABELS[rule.frequency]}
                            </span>
                            {isDue && (
                              <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                                Due now
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#7B8396]">
                            {comp?.name} · {rule.category} · Owner: {assignee?.name || 'Unassigned'} · Next due:{' '}
                            <span className="font-mono tabular-nums">{rule.nextDueDate}</span>
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateRecurringRule(rule.id, { active: !rule.active })}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            rule.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                              : 'border-[#E6E7EF] bg-[#FAFBFD] text-[#647087] dark:border-[#2A3042] dark:bg-[#1C202D]'
                          }`}
                        >
                          {rule.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRecurringRule(rule.id)}
                          className="rounded-lg p-1.5 text-[#8B93A7] hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 cursor-pointer"
                          title="Delete rule"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* COMPANIES TAB */}
      {tab === 'companies' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-[#E6E7EF] bg-white p-5 dark:border-[#242938] dark:bg-[#151821]">
            <h3 className="mb-3 font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Manage Company Workspaces</h3>
            <div className="divide-y divide-[#F1F2F7] dark:divide-[#212533]">
              {sortCompanies(state.companies).map((c) => {
                const taskCount = state.tasks.filter((t) => t.companyId === c.id).length;
                const isEditing = editingCompanyId === c.id;
                return (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <CompanyMark company={c} size="md" />
                      <div>
                        {isEditing ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editingCompanyName}
                              onChange={(e) => setEditingCompanyName(e.target.value)}
                              className="rounded-md border border-[#7661E2] px-2 py-1 text-xs focus:outline-none dark:bg-[#1C202D]"
                            />
                            <button
                              onClick={() => {
                                renameCompany(c.id, editingCompanyName);
                                setEditingCompanyId(null);
                              }}
                              className="text-xs font-semibold text-[#624CD4] cursor-pointer"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <p className={`text-sm font-semibold ${c.archived ? 'line-through text-slate-400' : 'text-[#171923] dark:text-[#EEF0F4]'}`}>
                            {c.name} <span className="ml-1 font-mono text-[11px] font-normal text-[#7B8396]">{c.shortCode}</span>
                          </p>
                        )}
                        <p className="text-[11px] text-[#7B8396]">{c.sector} · {taskCount} tasks</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setEditingCompanyId(c.id);
                          setEditingCompanyName(c.name);
                        }}
                        className="rounded-lg border border-[#E6E7EF] px-2.5 py-1 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] cursor-pointer"
                      >
                        Rename
                      </button>
                      <button
                        onClick={() => toggleArchiveCompany(c.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E6E7EF] px-2.5 py-1 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:text-[#CBD5E1] cursor-pointer"
                      >
                        <Archive className="h-3 w-3" />
                        {c.archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleAddCompany} className="rounded-xl border border-[#E6E7EF] bg-white p-5 space-y-3 dark:border-[#242938] dark:bg-[#151821]">
            <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Add New Company Workspace</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <input
                type="text"
                required
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                placeholder="Company name"
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
              />
              <input
                type="text"
                value={compCode}
                onChange={(e) => setCompCode(e.target.value)}
                placeholder="Short code (e.g. NVL)"
                maxLength={4}
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
              />
              <input
                type="text"
                value={compSector}
                onChange={(e) => setCompSector(e.target.value)}
                placeholder="Industry / sector"
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D] dark:text-[#EEF0F4]"
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={compColor}
                  onChange={(e) => setCompColor(e.target.value)}
                  className="h-9 w-12 rounded-lg border border-[#E6E7EF] cursor-pointer"
                />
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
                >
                  Add company
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* TEAM TAB */}
      {tab === 'team' && (
        <div className="space-y-5">
          <AccessManagementPanel showMatrix />
          <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
            <div className="border-b border-[#F0F1F6] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 dark:border-[#212533]">
              <div>
                <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                  Employees, Role Permissions &amp; Capacity
                </h3>
                <p className="text-[11px] text-[#7B8396]">
                  Configure approval rights, company access scoping, and weekly workload targets.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#7B8396]">
                <Shield className="h-3.5 w-3.5" /> Active user: {currentUser.name}
              </span>
            </div>
            <div className="custom-scrollbar overflow-x-auto">
              <table className="w-full min-w-[740px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#ECEEF4] bg-[#FAFBFD] text-[11px] font-medium text-[#6E778B] dark:border-[#212533] dark:bg-[#181B25]">
                    <th className="py-2.5 pl-5 pr-3">Employee</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Department</th>
                    <th className="py-2.5 px-3">Capacity</th>
                    <th className="py-2.5 px-3">Final Approval</th>
                    <th className="py-2.5 px-3 text-right">Companies</th>
                    {canManageTeam && <th className="py-2.5 pl-2 pr-5 text-right">Access</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F3F7] dark:divide-[#202432]">
                  {state.employees.filter((e) => e.accessStatus !== 'pending').map((emp) => {
                    const isExpanded = expandedEmpId === emp.id;
                    const activeCompanies = sortCompanies(state.companies.filter((c) => !c.archived));
                    const toggleCompanyAccess = (companyId: string) => {
                      const exists = emp.companyIds.includes(companyId);
                      const nextIds = exists
                        ? emp.companyIds.filter((id) => id !== companyId)
                        : [...emp.companyIds, companyId];
                      updateEmployee(emp.id, { companyIds: nextIds });
                    };

                    return (
                      <React.Fragment key={emp.id}>
                        <tr className={isExpanded ? 'bg-[#FAF9FF] dark:bg-[#7661E2]/5' : ''}>
                          <td className="py-2.5 pl-5 pr-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar employee={emp} size="sm" />
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{emp.name}</p>
                                  {emp.accessStatus === 'rejected' && (
                                    <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-500/15 dark:text-red-300">
                                      Declined
                                    </span>
                                  )}
                                </div>
                                {emp.email && <p className="text-[11px] text-[#7B8396]">{emp.email}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              value={emp.role}
                              disabled={!canManageTeam}
                              onChange={(e) => updateEmployee(emp.id, { role: e.target.value as UserRole })}
                              className="rounded-md border border-[#E6E7EF] bg-[#FAFBFD] px-2 py-1 text-[11px] disabled:opacity-60 dark:border-[#2A3042] dark:bg-[#1C202D]"
                            >
                              {ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#4B5565] dark:text-[#CBD5E1]">{emp.department}</td>
                          <td className="py-2.5 px-3 text-xs tabular-nums text-[#4B5565] dark:text-[#CBD5E1]">
                            {emp.weeklyCapacityHours || 40}h/wk
                          </td>
                          <td className="py-2.5 px-3">
                            <label className="inline-flex items-center gap-1.5 text-xs text-[#4B5565] cursor-pointer dark:text-[#CBD5E1]">
                              <input
                                type="checkbox"
                                disabled={!canManageTeam}
                                checked={emp.permissions.canApproveFinal}
                                onChange={(e) =>
                                  updateEmployee(emp.id, {
                                    permissions: { ...emp.permissions, canApproveFinal: e.target.checked },
                                  })
                                }
                                className="h-3.5 w-3.5 rounded accent-[#624CD4] disabled:opacity-60"
                              />
                              <span>Can approve final</span>
                            </label>
                          </td>
                          <td className="py-2.5 px-3 text-right text-xs text-[#7B8396] tabular-nums">
                            {isScopedComplianceRole(emp.role) ? `${emp.companyIds.length} assigned` : 'All companies'}
                          </td>
                          {canManageTeam && (
                            <td className="py-2.5 pl-2 pr-5 text-right">
                              <button
                                type="button"
                                onClick={() => setExpandedEmpId(isExpanded ? null : emp.id)}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E2E4ED] bg-white px-2 py-1 text-[11px] font-medium text-[#4B5565] hover:bg-[#F4F2FE] hover:text-[#4F3BB8] dark:border-[#2A3042] dark:bg-[#191D28] dark:text-[#CBD5E1] cursor-pointer"
                              >
                                Manage
                                {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                              </button>
                            </td>
                          )}
                        </tr>
                        {canManageTeam && isExpanded && (
                          <tr className="bg-[#FAF9FF]/80 dark:bg-[#171B26]">
                            <td colSpan={7} className="px-5 py-4">
                              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                                {/* Permissions toggles */}
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                    Role Permissions
                                  </p>
                                  <div className="space-y-1.5 text-xs text-[#4B5565] dark:text-[#CBD5E1]">
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={emp.permissions.canViewAllCompanies}
                                        onChange={(e) =>
                                          updateEmployee(emp.id, {
                                            permissions: { ...emp.permissions, canViewAllCompanies: e.target.checked },
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded accent-[#624CD4]"
                                      />
                                      View all companies
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={emp.permissions.canApproveFinal}
                                        onChange={(e) =>
                                          updateEmployee(emp.id, {
                                            permissions: { ...emp.permissions, canApproveFinal: e.target.checked },
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded accent-[#624CD4]"
                                      />
                                      Grant final approval authority
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={emp.permissions.canManageUsers}
                                        onChange={(e) =>
                                          updateEmployee(emp.id, {
                                            permissions: { ...emp.permissions, canManageUsers: e.target.checked },
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded accent-[#624CD4]"
                                      />
                                      Manage users &amp; permissions
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={emp.permissions.canManageCompanies}
                                        onChange={(e) =>
                                          updateEmployee(emp.id, {
                                            permissions: { ...emp.permissions, canManageCompanies: e.target.checked },
                                          })
                                        }
                                        className="h-3.5 w-3.5 rounded accent-[#624CD4]"
                                      />
                                      Manage companies &amp; workflows
                                    </label>
                                  </div>
                                </div>

                                {/* Weekly capacity editor */}
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                    Weekly Capacity Target
                                  </p>
                                  <div className="flex items-center gap-2">
                                    <input
                                      type="number"
                                      min={1}
                                      max={120}
                                      value={emp.weeklyCapacityHours || 40}
                                      onChange={(e) => {
                                        const val = Math.max(1, Math.min(120, Math.round(Number(e.target.value) || 40)));
                                        updateEmployee(emp.id, { weeklyCapacityHours: val });
                                      }}
                                      className="w-24 rounded-lg border border-[#DCE0EC] bg-white px-2.5 py-1.5 text-xs tabular-nums text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#2E3548] dark:bg-[#141720] dark:text-[#EEF0F4]"
                                    />
                                    <span className="text-xs text-[#647087] dark:text-[#9AA3B5]">hours / week</span>
                                  </div>
                                  <p className="text-[11px] text-[#7B8396]">
                                    Used for utilization bars and overload warnings in Team Overview.
                                  </p>
                                </div>

                                {/* Company scoping */}
                                <div className="space-y-2">
                                  <p className="text-[11px] font-semibold text-[#171923] dark:text-[#EEF0F4]">
                                    Company Access Scope
                                  </p>
                                  {!isScopedComplianceRole(emp.role) ? (
                                    <p className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                                      <Check className="h-3.5 w-3.5" />
                                      Access to all companies enabled
                                    </p>
                                  ) : (
                                    <div className="flex flex-wrap gap-2">
                                      {activeCompanies.map((c) => {
                                        const assigned = emp.companyIds.includes(c.id);
                                        return (
                                          <label
                                            key={c.id}
                                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                                              assigned
                                                ? 'border-[#7661E2]/50 bg-[#F4F2FE] text-[#4F3BB8] dark:border-[#7661E2]/50 dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                                                : 'border-[#E2E4ED] bg-white text-[#647087] dark:border-[#2A3042] dark:bg-[#141720] dark:text-[#9AA3B5]'
                                            }`}
                                          >
                                            <input
                                              type="checkbox"
                                              checked={assigned}
                                              onChange={() => toggleCompanyAccess(c.id)}
                                              className="h-3 w-3 rounded accent-[#624CD4]"
                                            />
                                            <CompanyMark company={c} size="xs" />
                                            {c.shortCode}
                                          </label>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Remove Member & Access */}
                              {(() => {
                                const isSelf = emp.id === currentUser.id || (authUser ? emp.id === authUser.uid : false);
                                const blockedDirector = emp.role === 'Director' && !actorCanRemoveDirector;
                                if (isSelf || blockedDirector) return null;
                                const isConfirming = confirmRemoveEmpId === emp.id;
                                return (
                                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E6E7EF] pt-3.5 dark:border-[#242938]">
                                    <p className="text-[11px] text-[#6B7280] dark:text-[#9AA3B5]">
                                      Permanently delete <strong className="font-medium text-[#171923] dark:text-[#EEF0F4]">{emp.name}</strong>&apos;s profile and revoke all workspace access.
                                    </p>
                                    {isConfirming ? (
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const ok = await removeMember(emp.id);
                                            if (ok) {
                                              setConfirmRemoveEmpId(null);
                                              setExpandedEmpId(null);
                                            }
                                          }}
                                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                          Confirm remove
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmRemoveEmpId(null)}
                                          className="rounded-lg border border-[#E2E4ED] bg-white px-3 py-1.5 text-xs font-medium text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:bg-[#191D28] dark:text-[#CBD5E1] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmRemoveEmpId(emp.id)}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-transparent dark:text-red-400 dark:hover:bg-red-500/10 cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        Remove member
                                      </button>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <form onSubmit={handleAddEmployee} className="rounded-xl border border-[#E6E7EF] bg-white p-5 space-y-3 dark:border-[#242938] dark:bg-[#151821]">
            <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Add Employee</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input
                type="text"
                required
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Full name"
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
              />
              <input
                type="email"
                value={empEmail}
                onChange={(e) => setEmpEmail(e.target.value)}
                placeholder="Work email (optional)"
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
              />
              <select
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value as UserRole)}
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <select
                value={empDept}
                onChange={(e) => setEmpDept(e.target.value as Department)}
                className="rounded-lg border border-[#E6E7EF] bg-[#FAFBFD] px-3 py-2 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-[#624CD4] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
              >
                Add member
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Calendar as CalendarIcon, Database, GanttChartSquare, Loader2, LogOut, Sparkles } from 'lucide-react';
import { INITIAL_FILTERS, NavPage, TaskFilters, TaskStatus, TaskViewMode } from '@/src/types/models';
import { StoreProvider, useStore } from '@/src/context/StoreContext';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { AuthScreen } from '@/src/components/auth/AuthScreen';
import { AccessLounge } from '@/src/components/auth/AccessLounge';
import { Sidebar } from '@/src/components/layout/Sidebar';
import { TopHeader } from '@/src/components/layout/TopHeader';
import { MobileBottomNav } from '@/src/components/layout/MobileBottomNav';
import { canAccessCompany, filterAccessibleTasks, isScopedComplianceRole } from '@/src/lib/utils';
import { ToastContainer } from '@/src/components/ui/Primitives';
import { NorthSyncLogo } from '@/src/components/ui/NorthSyncLogo';
import { MasterDashboard } from '@/src/pages/MasterDashboard';
import { MyWorkspace } from '@/src/pages/MyWorkspace';
import { AllTasksPage } from '@/src/pages/AllTasksPage';
import { ApprovalsPage } from '@/src/pages/ApprovalsPage';
import { DailySummaryPage } from '@/src/pages/DailySummaryPage';
import { TeamOverviewPage } from '@/src/pages/TeamOverviewPage';
import { NotificationsPage } from '@/src/pages/NotificationsPage';
import { CompanyWorkspace } from '@/src/pages/CompanyWorkspace';
import { SettingsPage } from '@/src/pages/SettingsPage';
import { TaskCalendar } from '@/src/components/tasks/TaskCalendar';
import { TaskGanttRoadmap } from '@/src/components/tasks/TaskGanttRoadmap';
import { CreateTaskModal } from '@/src/components/modals/CreateTaskModal';
import { TaskDetailDrawer } from '@/src/components/modals/TaskDetailDrawer';
import { CommandPalette } from '@/src/components/modals/CommandPalette';
import { CalendarSyncModal } from '@/src/components/modals/CalendarSyncModal';
import { CalendarSyncButton } from '@/src/components/calendar/CalendarSyncButton';

function AppShell() {
  const {
    state,
    currentUser,
    authUser,
    authReady,
    isDemoMode,
    workspaceNeedsSetup,
    workspaceLoading,
    currentMemberStatus,
    initializeWorkspace,
    enterDemoMode,
    signOutUser,
    getCompany,
    toasts,
    dismissToast,
  } = useStore();

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [globalSearch, setGlobalSearch] = useState('');
  const [taskFilters, setTaskFilters] = useState<TaskFilters>(INITIAL_FILTERS);
  const [taskViewMode, setTaskViewMode] = useState<TaskViewMode>('board');
  const [calendarViewMode, setCalendarViewMode] = useState<'calendar' | 'roadmap'>('calendar');

  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [newTaskPreset, setNewTaskPreset] = useState<{ companyId?: string; status?: TaskStatus }>({});
  const [commandOpen, setCommandOpen] = useState(false);
  const [calendarSyncOpen, setCalendarSyncOpen] = useState(false);

  const navigate = (page: NavPage, companyId?: string | null) => {
    setActivePage(page);
    setActiveCompanyId(companyId ?? null);
  };

  const openCompany = (companyId: string) => {
    setActivePage('company');
    setActiveCompanyId(companyId);
  };

  const openNewTask = (preset?: { companyId?: string; status?: TaskStatus }) => {
    setNewTaskPreset(preset || {});
    setNewTaskOpen(true);
  };

  // Loading gate
  if (!authReady || workspaceLoading || (!isDemoMode && authUser && !workspaceNeedsSetup && currentMemberStatus === 'loading')) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F6FA] text-[#171923] dark:bg-[#0D0F14] dark:text-[#EEF0F4]">
        <NorthSyncLogo size="xl" className="mb-4" />
        <div className="flex items-center gap-2 text-sm font-medium text-[#4B5565] dark:text-[#9AA3B5]">
          <Loader2 className="h-4 w-4 animate-spin text-[#624CD4]" />
          <span>Loading NorthSync workspace...</span>
        </div>
      </div>
    );
  }

  // Auth gate
  if (!authUser && !isDemoMode) {
    return (
      <>
        <AuthScreen />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // Access Lounge waiting list for new/declined accounts
  if (!isDemoMode && authUser && !workspaceNeedsSetup && (currentMemberStatus === 'pending' || currentMemberStatus === 'rejected')) {
    return (
      <>
        <AccessLounge />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  // First-time workspace setup gate for live Firestore
  if (workspaceNeedsSetup && !isDemoMode) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6FA] p-4 dark:bg-[#0D0F14]">
        <div className="w-full max-w-lg rounded-2xl border border-[#E6E7EF] bg-white p-7 shadow-xl shadow-slate-900/5 space-y-6 dark:border-[#242938] dark:bg-[#141720]">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#624CD4] text-white">
              <Database className="h-5 w-5" />
            </span>
            <div>
              <h1 className="font-display text-lg font-bold text-[#171923] dark:text-[#EEF0F4]">
                Initialize NorthSync Workspace
              </h1>
              <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
                Signed in as {authUser?.email}
              </p>
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[#4B5565] dark:text-[#CBD5E1]">
            Your Cloud Firestore database is connected and ready. Choose how you want to set up the six company workspaces and workflow templates for your team.
          </p>

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => initializeWorkspace(true)}
              className="flex w-full items-center justify-between rounded-xl bg-[#624CD4] px-4 py-3.5 text-left text-white transition-colors hover:bg-[#533FC0] cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold">Initialize with 6 Companies + Starter Data</p>
                <p className="text-xs text-white/80">
                  Creates VSE Capitals, Northvale, Northvale Capital Partners, HoneyVerse, Integra Switchgear, Nexa Global, 4 workflows, and starter tasks.
                </p>
              </div>
              <Sparkles className="h-4 w-4 shrink-0 ml-3" />
            </button>

            <button
              type="button"
              onClick={() => initializeWorkspace(false)}
              className="flex w-full items-center justify-between rounded-xl border border-[#E2E4ED] bg-[#FAFBFD] px-4 py-3.5 text-left text-[#171923] transition-colors hover:border-[#7661E2]/50 hover:bg-[#F4F2FE]/60 dark:border-[#2A3042] dark:bg-[#191D28] dark:text-[#EEF0F4] cursor-pointer"
            >
              <div>
                <p className="text-sm font-semibold">Start Clean with 6 Companies</p>
                <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
                  Creates the 6 company workspaces and default workflows with zero sample tasks.
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-[#F0F1F6] pt-4 text-xs dark:border-[#212533]">
            <button
              type="button"
              onClick={enterDemoMode}
              className="font-medium text-[#624CD4] hover:underline cursor-pointer dark:text-[#B7A9FA]"
            >
              Explore local demo mode instead
            </button>
            <button
              type="button"
              onClick={signOutUser}
              className="inline-flex items-center gap-1.5 text-[#647087] hover:text-[#171923] dark:text-[#9AA3B5] dark:hover:text-[#EEF0F4] cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    );
  }

  const activeCompany = activeCompanyId ? getCompany(activeCompanyId) : undefined;

  const calendarTasks = filterAccessibleTasks(state.tasks, currentUser)
    .filter((t) => !t.archived)
    .filter((t) =>
      globalSearch ? `${t.title} ${t.code} ${t.category}`.toLowerCase().includes(globalSearch.toLowerCase()) : true
    );

  return (
    <div className="flex min-h-screen bg-[#FAFAFB] text-[#14151A] dark:bg-[#0C0D10] dark:text-[#EDEEF2]">
      <Sidebar
        activePage={activePage}
        activeCompanyId={activeCompanyId}
        onNavigate={navigate}
        onOpenNewTask={openNewTask}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopHeader
          activePage={activePage}
          activeCompanyName={activeCompany?.name}
          globalSearch={globalSearch}
          onGlobalSearchChange={(val) => {
            setGlobalSearch(val);
            if (val && activePage !== 'tasks' && activePage !== 'calendar') {
              setActivePage('tasks');
            }
          }}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenNewTask={() => openNewTask(activePage === 'company' && activeCompanyId ? { companyId: activeCompanyId } : undefined)}
          onNavigate={(p) => navigate(p)}
          onOpenTask={(id) => setSelectedTaskId(id)}
          onOpenCommandPalette={() => setCommandOpen(true)}
        />

        <main className="flex-1 pb-20 lg:pb-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activePage}-${activeCompanyId || ''}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activePage === 'dashboard' && (
                <MasterDashboard
                  onOpenCompany={openCompany}
                  onOpenTask={setSelectedTaskId}
                  onOpenNewTask={openNewTask}
                  onNavigate={(p) => navigate(p)}
                />
              )}

              {activePage === 'my-workspace' && (
                <MyWorkspace
                  onOpenTask={setSelectedTaskId}
                  onOpenNewTask={() => openNewTask()}
                />
              )}

              {activePage === 'tasks' && (
                <AllTasksPage
                  filters={taskFilters}
                  onFiltersChange={setTaskFilters}
                  globalSearch={globalSearch}
                  viewMode={taskViewMode}
                  onViewModeChange={setTaskViewMode}
                  onSelectTask={setSelectedTaskId}
                  onOpenNewTask={openNewTask}
                />
              )}

              {activePage === 'approvals' && <ApprovalsPage onOpenTask={setSelectedTaskId} />}

              {activePage === 'calendar' && (
                <div className="mx-auto max-w-[1440px] space-y-4 p-4 lg:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#171923] dark:text-[#EEF0F4]">
                        {calendarViewMode === 'calendar' ? 'Master Deadline Calendar' : 'Cross-Company Gantt Roadmap'}
                      </h2>
                      <p className="text-xs text-[#647087] dark:text-[#9AA3B5]">
                        {isScopedComplianceRole(currentUser.role)
                          ? 'Scheduled task deadlines for your assigned company account.'
                          : calendarViewMode === 'calendar'
                            ? 'Scheduled task deadlines across all six NorthSync companies.'
                            : 'Drag task bars to reschedule or drag edges to adjust duration across all six NorthSync companies.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <CalendarSyncButton onOpenModal={() => setCalendarSyncOpen(true)} />

                      <div className="flex items-center gap-1 rounded-lg border border-[#E6E7EF] bg-white p-1 dark:border-[#242938] dark:bg-[#151821]">
                        <button
                          type="button"
                          onClick={() => setCalendarViewMode('calendar')}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            calendarViewMode === 'calendar'
                              ? 'bg-[#F4F2FE] text-[#4F3BB8] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                              : 'text-[#647087] hover:text-[#171923] dark:text-[#9AA3B5]'
                          }`}
                        >
                          <CalendarIcon className="h-3.5 w-3.5" />
                          <span>Calendar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarViewMode('roadmap')}
                          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                            calendarViewMode === 'roadmap'
                              ? 'bg-[#F4F2FE] text-[#4F3BB8] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                              : 'text-[#647087] hover:text-[#171923] dark:text-[#9AA3B5]'
                          }`}
                        >
                          <GanttChartSquare className="h-3.5 w-3.5" />
                          <span>Gantt Roadmap</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  {calendarViewMode === 'calendar' ? (
                    <TaskCalendar tasks={calendarTasks} onSelectTask={setSelectedTaskId} />
                  ) : (
                    <TaskGanttRoadmap tasks={calendarTasks} onSelectTask={setSelectedTaskId} />
                  )}
                </div>
              )}

              {activePage === 'daily-summary' && <DailySummaryPage onOpenTask={setSelectedTaskId} />}

              {activePage === 'team' && <TeamOverviewPage onOpenTask={setSelectedTaskId} />}

              {activePage === 'notifications' && <NotificationsPage onOpenTask={setSelectedTaskId} />}

              {activePage === 'company' && activeCompanyId && canAccessCompany(currentUser, activeCompanyId) && (
                <CompanyWorkspace
                  companyId={activeCompanyId}
                  onSelectTask={setSelectedTaskId}
                  onOpenNewTask={openNewTask}
                />
              )}
              {activePage === 'company' && activeCompanyId && !canAccessCompany(currentUser, activeCompanyId) && (
                <MasterDashboard
                  onOpenCompany={openCompany}
                  onOpenTask={setSelectedTaskId}
                  onOpenNewTask={openNewTask}
                  onNavigate={(p) => navigate(p)}
                />
              )}

              {activePage === 'settings' && <SettingsPage />}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Create Task Modal */}
      <CreateTaskModal
        key={newTaskOpen ? `open-${newTaskPreset.companyId || ''}-${newTaskPreset.status || ''}` : 'closed'}
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        presetCompanyId={newTaskPreset.companyId}
        presetStatus={newTaskPreset.status}
      />

      {/* Task Detail Drawer */}
      <TaskDetailDrawer taskId={selectedTaskId} onClose={() => setSelectedTaskId(null)} />

      {/* Cmd/Ctrl+K Command Palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onToggle={() => setCommandOpen((v) => !v)}
        onNavigate={navigate}
        onOpenTask={setSelectedTaskId}
        onOpenNewTask={() => openNewTask(activePage === 'company' && activeCompanyId ? { companyId: activeCompanyId } : undefined)}
      />

      {/* Google Calendar Sync Confirmation Modal */}
      <CalendarSyncModal
        open={calendarSyncOpen}
        onClose={() => setCalendarSyncOpen(false)}
        tasks={calendarTasks}
        heading="Sync Calendar to Google Calendar"
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        activePage={activePage}
        onNavigate={(p) => navigate(p)}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}

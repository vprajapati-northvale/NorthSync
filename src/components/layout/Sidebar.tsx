import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Plus,
  Settings,
  UserCircle2,
  Users,
  X,
  ArrowUpDown,
} from 'lucide-react';
import { NavPage } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { canAccessCompany, filterAccessibleTasks, isManagerOrDirector, sortCompanies } from '@/src/lib/utils';
import { Avatar, CompanyMark } from '@/src/components/ui/Primitives';
import { NorthSyncLogo } from '@/src/components/ui/NorthSyncLogo';

interface SidebarProps {
  activePage: NavPage;
  activeCompanyId: string | null;
  onNavigate: (page: NavPage, companyId?: string | null) => void;
  onOpenNewTask: (preset?: { companyId?: string }) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  activeCompanyId,
  onNavigate,
  onOpenNewTask,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { state, currentUser, isDemoMode, isLiveMode, signOutUser, switchCurrentUser, updateSettings } = useStore();
  const [switcherOpen, setSwitcherOpen] = useState(false);

  const collapsed = state.settings.sidebarCollapsed && !mobileOpen;

  const accessibleActiveTasks = filterAccessibleTasks(state.tasks, currentUser).filter((t) => !t.archived);

  const unreadCount = state.notifications.filter((n) => n.recipientId === currentUser.id && !n.read).length;
  const awaitingApprovals = accessibleActiveTasks.filter(
    (t) =>
      (t.status === 'final_approval_pending' || t.status === 'under_review') &&
      (t.reviewerId === currentUser.id || (currentUser.permissions.canApproveFinal && t.status === 'final_approval_pending'))
  ).length;

  const pendingAccessCount = isManagerOrDirector(currentUser)
    ? state.employees.filter((e) => e.accessStatus === 'pending').length
    : 0;

  const activeCompanies = sortCompanies(
    state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))
  );

  const navItems: Array<{ id: NavPage; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'dashboard', label: 'Master Dashboard', icon: LayoutDashboard },
    { id: 'my-workspace', label: 'My Workspace', icon: UserCircle2 },
    { id: 'tasks', label: 'All Tasks', icon: CheckSquare },
    { id: 'approvals', label: 'Approvals', icon: ClipboardCheck, badge: awaitingApprovals || undefined },
    { id: 'calendar', label: 'Calendar', icon: Calendar },
    { id: 'daily-summary', label: 'Daily Summary', icon: FileBarChart2 },
    { id: 'team', label: 'Team Overview', icon: Users, badge: pendingAccessCount || undefined },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadCount || undefined },
  ];

  const handleNav = (page: NavPage, compId?: string | null) => {
    onNavigate(page, compId ?? null);
    onCloseMobile();
  };

  const sidebarContent = (
    <aside
      className={`flex h-full flex-col border-r border-[#ECEEF2] bg-[#FCFCFD] transition-all duration-200 dark:border-[#1B1D24] dark:bg-[#0E0F13] ${
        collapsed ? 'w-[68px]' : 'w-[244px]'
      }`}
    >
      {/* Brand header */}
      <div className={`flex h-14 items-center justify-between px-4 ${collapsed ? 'justify-center px-2' : ''}`}>
        <button
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7661E2]/40 rounded-lg"
        >
          <NorthSyncLogo
            size="md"
            showWordmark={!collapsed}
          />
        </button>

        {mobileOpen ? (
          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          !collapsed && (
            <button
              onClick={() => updateSettings({ sidebarCollapsed: true })}
              className="rounded-lg p-1 text-slate-400 hover:bg-[#F3F4F8] hover:text-slate-700 dark:hover:bg-[#1E2230] dark:hover:text-slate-200 cursor-pointer"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed */}
      {collapsed && !mobileOpen && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => updateSettings({ sidebarCollapsed: false })}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#F3F4F8] hover:text-slate-700 dark:hover:bg-[#1E2230] dark:hover:text-slate-200 cursor-pointer"
            title="Expand sidebar"
            aria-label="Expand sidebar"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Quick Add Task button */}
      <div className={`px-3 pt-1 pb-3 ${collapsed ? 'flex justify-center' : ''}`}>
        <button
          onClick={() => {
            onOpenNewTask(activePage === 'company' && activeCompanyId ? { companyId: activeCompanyId } : undefined);
            onCloseMobile();
          }}
          className={`flex items-center justify-center gap-2 rounded-lg border border-[#E5E7EE] bg-white text-xs font-medium text-[#14151A] transition-colors hover:border-[#D1D5E0] hover:bg-[#F7F8FA] dark:border-[#232630] dark:bg-[#15171E] dark:text-[#EDEEF2] dark:hover:bg-[#1A1D26] cursor-pointer ${
            collapsed ? 'h-9 w-9 p-0' : 'w-full px-3 py-1.5'
          }`}
          title="Add Task"
        >
          <Plus className="h-3.5 w-3.5 shrink-0 text-[#6B7280] dark:text-[#8E96AA]" />
          {!collapsed && <span className="whitespace-nowrap">New task</span>}
        </button>
      </div>

      {/* Scrollable navigation area */}
      <div className="custom-scrollbar flex-1 overflow-y-auto px-3 py-2 space-y-5">
        {/* Main nav */}
        <nav className="space-y-0.5" aria-label="Primary">
          {!collapsed && (
            <p className="px-2.5 pb-1.5 text-[11px] font-medium text-[#8B93A7] dark:text-[#6E778C]">Overview</p>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                title={collapsed ? item.label : undefined}
                className={`relative group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
                  collapsed ? 'justify-center px-0' : ''
                } ${
                  isActive
                    ? 'text-[#14151A] dark:text-[#F5F6F8]'
                    : 'text-[#5A6070] hover:bg-[#F4F5F8] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:bg-[#15171F] dark:hover:text-[#EDEEF2]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 -z-0 rounded-lg bg-[#EFF0F4] dark:bg-[#191B23]"
                    aria-hidden="true"
                  />
                )}
                <Icon className={`relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105 ${isActive ? 'text-[#624CD4] dark:text-[#A99BF8]' : 'text-[#8C92A3] group-hover:text-[#5A6070] dark:group-hover:text-[#C4C9D6]'}`} />
                {!collapsed && <span className="relative z-10 flex-1 truncate text-left whitespace-nowrap">{item.label}</span>}
                {!collapsed && item.badge && (
                  <span
                    className={`relative z-10 rounded-md px-1.5 py-0.5 text-[10px] font-medium tabular-nums ${
                      item.id === 'notifications'
                        ? 'bg-[#14151A] text-white dark:bg-[#EDEEF2] dark:text-[#0C0D10]'
                        : item.id === 'team'
                          ? 'bg-[#F4F2FE] text-[#5B45D6] dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]'
                          : 'text-[#6B7280] dark:text-[#8E95A8]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Companies section */}
        <div className="space-y-0.5">
          {!collapsed && (
            <div className="flex items-center justify-between px-2.5 pb-1.5">
              <p className="text-[11px] font-medium text-[#8B93A7] dark:text-[#6E778C]">Companies</p>
              <span className="text-[10px] text-[#9AA2B5] tabular-nums">
                {activeCompanies.filter((c) => c.id !== 'comp-northsync-desk' && c.shortCode !== 'DESK').length}
              </span>
            </div>
          )}
          {activeCompanies.map((company) => {
            const isActive = activePage === 'company' && activeCompanyId === company.id;
            const isDesk = company.id === 'comp-northsync-desk' || company.shortCode === 'DESK';
            const openCount = accessibleActiveTasks.filter((t) => t.companyId === company.id && t.status !== 'completed').length;
            return (
              <React.Fragment key={company.id}>
                {isDesk && (
                  <div className="my-2 border-t border-[#ECEEF2] pt-2 dark:border-[#1B1D24]">
                    {!collapsed && (
                      <p className="px-2.5 pb-1 text-[10px] font-medium uppercase tracking-wider text-[#9AA2B5] dark:text-[#636B80]">
                        General
                      </p>
                    )}
                  </div>
                )}
                <button
                  onClick={() => handleNav('company', company.id)}
                  title={collapsed ? company.name : undefined}
                  className={`group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                    collapsed ? 'justify-center px-0' : ''
                  } ${
                    isActive
                      ? 'bg-[#EFF0F4] text-[#14151A] dark:bg-[#191B23] dark:text-[#F5F6F8]'
                      : 'text-[#5A6070] hover:bg-[#F4F5F8] hover:text-[#14151A] hover:translate-x-[1px] dark:text-[#8E95A8] dark:hover:bg-[#15171F] dark:hover:text-[#EDEEF2]'
                  }`}
                >
                  <CompanyMark company={company} size="sm" />
                  {!collapsed && (
                    <>
                      <span className="flex-1 truncate text-left whitespace-nowrap">{company.name}</span>
                      <span className="text-[11px] text-[#9AA2B5] tabular-nums dark:text-[#6E778C]">{openCount}</span>
                    </>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Bottom settings & user profile */}
      <div className="border-t border-[#ECEEF2] p-3 space-y-1 dark:border-[#1B1D24]">
        <button
          onClick={() => handleNav('settings')}
          title={collapsed ? 'Settings' : undefined}
          className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition-colors cursor-pointer ${
            collapsed ? 'justify-center px-0' : ''
          } ${
            activePage === 'settings'
              ? 'bg-[#EFF0F4] text-[#14151A] dark:bg-[#191B23] dark:text-[#F5F6F8]'
              : 'text-[#5A6070] hover:bg-[#F4F5F8] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:bg-[#15171F] dark:hover:text-[#EDEEF2]'
          }`}
        >
          <Settings className="h-4 w-4 shrink-0 text-[#848CA0]" />
          {!collapsed && <span className="whitespace-nowrap">Settings</span>}
        </button>

        {/* Sign out button in live mode */}
        {isLiveMode && (
          <button
            onClick={() => signOutUser()}
            title={collapsed ? 'Sign out' : undefined}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#4B5565] transition-colors hover:bg-red-50 hover:text-red-700 dark:text-[#9CA5B8] dark:hover:bg-red-500/10 dark:hover:text-red-300 cursor-pointer ${
              collapsed ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#848CA0]" />
            {!collapsed && <span className="whitespace-nowrap">Sign out</span>}
          </button>
        )}

        {/* User profile + demo-only role switcher */}
        <div className="relative">
          {isDemoMode ? (
            <button
              onClick={() => setSwitcherOpen((v) => !v)}
              className={`flex w-full items-center gap-2.5 rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] p-2 text-left transition-colors hover:border-[#D6DAE6] dark:border-[#222634] dark:bg-[#161923] dark:hover:border-[#32384D] cursor-pointer ${
                collapsed ? 'justify-center p-1.5' : ''
              }`}
              title="Switch active user view (Demo Mode)"
            >
              <Avatar employee={currentUser} size="sm" />
              {!collapsed && (
                <>
                  <div className="min-w-0 flex-1 leading-tight">
                    <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{currentUser.name}</p>
                    <p className="truncate text-[11px] text-[#7B8396] dark:text-[#8E96AA]">{currentUser.role}</p>
                  </div>
                  <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-[#9AA2B5]" />
                </>
              )}
            </button>
          ) : (
            <div
              className={`flex w-full items-center gap-2.5 rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] p-2 text-left dark:border-[#222634] dark:bg-[#161923] ${
                collapsed ? 'justify-center p-1.5' : ''
              }`}
              title={`${currentUser.name} · ${currentUser.role}`}
            >
              <Avatar employee={currentUser} size="sm" />
              {!collapsed && (
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{currentUser.name}</p>
                  <p className="truncate text-[11px] text-[#7B8396] dark:text-[#8E96AA]">{currentUser.role}</p>
                </div>
              )}
            </div>
          )}

          {isDemoMode && switcherOpen && (
            <div
              className="fixed inset-0 z-40"
              onClick={() => setSwitcherOpen(false)}
              aria-hidden="true"
            />
          )}
          {isDemoMode && switcherOpen && (
            <div
              className={`absolute bottom-14 z-50 w-64 rounded-xl border border-[#E6E7EF] bg-white p-1.5 shadow-xl shadow-slate-900/10 dark:border-[#2A3042] dark:bg-[#191D28] ${
                collapsed ? 'left-14' : 'left-0'
              }`}
            >
              <p className="px-2.5 py-1.5 text-[11px] font-medium text-[#7B8396] dark:text-[#8E96AA]">
                Switch perspective (Demo Mode)
              </p>
              <div className="custom-scrollbar max-h-64 overflow-y-auto space-y-0.5">
                {state.employees.filter((e) => e.accessStatus !== 'pending' && e.accessStatus !== 'rejected').map((emp) => (
                  <button
                    key={emp.id}
                    onClick={() => {
                      switchCurrentUser(emp.id);
                      setSwitcherOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors cursor-pointer ${
                      emp.id === currentUser.id
                        ? 'bg-[#F4F2FE] dark:bg-[#7661E2]/20'
                        : 'hover:bg-[#F5F6FA] dark:hover:bg-[#222736]'
                    }`}
                  >
                    <Avatar employee={emp} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#171923] dark:text-[#EEF0F4]">{emp.name}</p>
                      <p className="truncate text-[10px] text-[#7B8396] dark:text-[#8E96AA]">{emp.role}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <div className="hidden lg:block h-screen sticky top-0 shrink-0">{sidebarContent}</div>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}

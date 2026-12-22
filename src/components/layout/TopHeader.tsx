import React, { useEffect, useState } from 'react';
import { Bell, Command, Database, Menu, Moon, Pause, Play, Plus, Search, Square, Sun } from 'lucide-react';
import { NavPage } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { formatTimerSeconds } from '@/src/lib/utils';

interface TopHeaderProps {
  activePage: NavPage;
  activeCompanyName?: string;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onOpenMobileMenu: () => void;
  onOpenNewTask: () => void;
  onNavigate: (page: NavPage) => void;
  onOpenTask: (taskId: string) => void;
  onOpenCommandPalette: () => void;
}

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Master Dashboard',
  'my-workspace': 'My Workspace',
  tasks: 'All Tasks',
  approvals: 'Approvals',
  calendar: 'Calendar',
  'daily-summary': 'Daily Summary',
  team: 'Team Overview',
  notifications: 'Notifications',
  company: 'Company Workspace',
  settings: 'Settings',
};

export function TopHeader({
  activePage,
  activeCompanyName,
  globalSearch,
  onGlobalSearchChange,
  onOpenMobileMenu,
  onOpenNewTask,
  onNavigate,
  onOpenTask,
  onOpenCommandPalette,
}: TopHeaderProps) {
  const { state, currentUser, isLiveMode, updateSettings, pauseTimer, resumeTimer, submitTimerWork } = useStore();
  const [elapsed, setElapsed] = useState(0);

  const unreadCount = state.notifications.filter((n) => n.recipientId === currentUser.id && !n.read).length;
  const activeTimer = state.activeTimer;
  const timerTask = activeTimer ? state.tasks.find((t) => t.id === activeTimer.taskId) : undefined;

  useEffect(() => {
    if (!activeTimer) {
      setElapsed(0);
      return;
    }
    const tick = () => {
      const currentRun = activeTimer.running
        ? Math.floor((Date.now() - new Date(activeTimer.startedAt).getTime()) / 1000)
        : 0;
      setElapsed(activeTimer.elapsedSecondsBeforePause + Math.max(0, currentRun));
    };
    tick();
    if (!activeTimer.running) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeTimer]);

  const title = activePage === 'company' && activeCompanyName ? activeCompanyName : PAGE_TITLES[activePage];

  return (
    <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-4 border-b border-[#E6E7EF] bg-white/90 px-4 backdrop-blur-md lg:px-6 dark:border-[#222634] dark:bg-[#11131A]/90">
      {/* Left: Hamburger + Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMobileMenu}
          className="lg:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E7EF] text-slate-600 hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:text-slate-300 cursor-pointer"
          aria-label="Open menu"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          {activePage === 'company' && activeCompanyName ? (
            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                onClick={() => onNavigate('dashboard')}
                className="text-[#7B8396] hover:text-[#171923] dark:hover:text-[#EEF0F4] whitespace-nowrap cursor-pointer"
              >
                Companies
              </button>
              <span className="text-[#C1C7D4]">/</span>
              <h1 className="truncate font-display text-[16px] font-bold text-[#171923] dark:text-[#EEF0F4]">{title}</h1>
            </div>
          ) : (
            <h1 className="truncate font-display text-[16px] font-bold tracking-tight text-[#171923] dark:text-[#EEF0F4] whitespace-nowrap">
              {title}
            </h1>
          )}
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2.5 shrink-0">
        {/* Global search */}
        <div className="relative hidden md:block w-52 lg:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C95A8]" />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => onGlobalSearchChange(e.target.value)}
            placeholder="Search tasks, codes, teams..."
            className="w-full rounded-lg border border-[#E6E7EF] bg-[#F7F8FB] py-1.5 pl-8 pr-3 text-xs text-[#171923] placeholder:text-[#8C95A8] transition-colors focus:border-[#7661E2] focus:bg-white focus:outline-none dark:border-[#262B3A] dark:bg-[#171A24] dark:text-[#EEF0F4] dark:focus:bg-[#1C202D]"
          />
        </div>

        {/* Mobile search icon trigger */}
        <button
          onClick={onOpenCommandPalette}
          aria-label="Search tasks and companies"
          className="md:hidden flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E7EF] bg-[#F7F8FB] text-[#606A7E] transition-colors hover:bg-white hover:text-[#171923] dark:border-[#262B3A] dark:bg-[#171A24] dark:text-[#9AA3B5] cursor-pointer"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Command Palette trigger */}
        <button
          onClick={onOpenCommandPalette}
          title="Open quick command palette (Cmd/Ctrl+K)"
          className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E6E7EF] bg-[#F7F8FB] px-2.5 text-[11px] font-medium text-[#606A7E] transition-colors hover:border-[#C9CEE0] hover:bg-white hover:text-[#171923] dark:border-[#262B3A] dark:bg-[#171A24] dark:text-[#9AA3B5] dark:hover:bg-[#1C202D] dark:hover:text-[#EEF0F4] cursor-pointer"
        >
          <Command className="h-3.5 w-3.5" />
          <span className="font-mono text-[10px]">K</span>
        </button>

        {/* Live Active Work Timer (only rendered when timer is actually active) */}
        {activeTimer && timerTask && (
          <div className="hidden sm:flex items-center gap-2 rounded-lg border border-[#D7CFFA] bg-[#F4F2FE] px-2.5 py-1.5 dark:border-[#7661E2]/40 dark:bg-[#7661E2]/15">
            <button
              onClick={() => onOpenTask(timerTask.id)}
              className="text-[11px] font-semibold text-[#4F3BB8] hover:underline whitespace-nowrap dark:text-[#CFC6FD] cursor-pointer"
            >
              {timerTask.code}
            </button>
            <span className="font-mono text-[11px] font-semibold text-[#171923] tabular-nums dark:text-[#EEF0F4]">
              {formatTimerSeconds(elapsed)}
            </span>
            <button
              onClick={() => (activeTimer.running ? pauseTimer() : resumeTimer())}
              className="rounded p-0.5 text-[#4F3BB8] hover:bg-white/70 dark:text-[#CFC6FD] dark:hover:bg-white/10 cursor-pointer"
              title={activeTimer.running ? 'Pause timer' : 'Resume timer'}
            >
              {activeTimer.running ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <button
              onClick={() => submitTimerWork(timerTask.id, 'Logged via top bar timer')}
              className="rounded p-0.5 text-emerald-700 hover:bg-white/70 dark:text-emerald-300 dark:hover:bg-white/10 cursor-pointer"
              title="Stop and log time"
            >
              <Square className="h-3 w-3 fill-current" />
            </button>
          </div>
        )}

        {/* Clear Live Firestore / Demo Mode indicator */}
        {isLiveMode ? (
          <button
            onClick={() => onNavigate('settings')}
            title="Synced live with Cloud Firestore and Google Sign-In."
            className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/90 px-2.5 py-1.5 text-[11px] font-medium text-emerald-800 transition-colors hover:bg-emerald-100 whitespace-nowrap dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300 cursor-pointer"
          >
            <Database className="h-3 w-3" />
            Live · Firestore
          </button>
        ) : (
          <button
            onClick={() => onNavigate('settings')}
            title="Running locally with realistic sample data. Sign in via Settings to connect live Cloud Firestore."
            className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 transition-colors hover:bg-amber-100 whitespace-nowrap dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 cursor-pointer"
          >
            Sample Data · Demo Mode
          </button>
        )}

        {/* Notifications icon */}
        <button
          onClick={() => onNavigate('notifications')}
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E7EF] text-[#4B5565] transition-colors hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:text-[#9CA5B8] dark:hover:bg-[#1A1E29] cursor-pointer"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white tabular-nums">
              {unreadCount}
            </span>
          )}
        </button>

        {/* Theme toggle */}
        <button
          onClick={() => updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })}
          aria-label="Toggle color theme"
          title={state.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E6E7EF] text-[#4B5565] transition-colors hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:text-[#9CA5B8] dark:hover:bg-[#1A1E29] cursor-pointer"
        >
          {state.settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Primary Add Task button */}
        <button
          onClick={onOpenNewTask}
          aria-label="Add task"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#624CD4] px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#533FC0] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Add task</span>
        </button>
      </div>
    </header>
  );
}

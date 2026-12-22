import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Moon,
  Plus,
  Repeat,
  Search,
  Settings,
  Sun,
  UserCircle2,
  Users,
} from 'lucide-react';
import { NavPage } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { canAccessCompany, filterAccessibleTasks, sortCompanies, STATUS_META } from '@/src/lib/utils';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onToggle: () => void;
  onNavigate: (page: NavPage, companyId?: string | null) => void;
  onOpenTask: (taskId: string) => void;
  onOpenNewTask: () => void;
}

interface PaletteItem {
  id: string;
  section: string;
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accentColor?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onToggle,
  onNavigate,
  onOpenTask,
  onOpenNewTask,
}: CommandPaletteProps) {
  const {
    state,
    currentUser,
    authUser,
    isLiveMode,
    updateSettings,
    generateDueRecurringTasks,
    signOutUser,
    showToast,
  } = useStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onToggle();
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onToggle, onClose]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();

    const quickActions: PaletteItem[] = [
      {
        id: 'act-new-task',
        section: 'Quick Actions',
        label: 'Create new task',
        subtitle: 'Open task creation modal',
        icon: Plus,
        onSelect: () => {
          onClose();
          onOpenNewTask();
        },
      },
      {
        id: 'act-theme',
        section: 'Quick Actions',
        label: state.settings.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode',
        subtitle: 'Toggle interface appearance',
        icon: state.settings.theme === 'dark' ? Sun : Moon,
        onSelect: () => {
          updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' });
          onClose();
        },
      },
      {
        id: 'act-recurring',
        section: 'Quick Actions',
        label: 'Generate due recurring tasks',
        subtitle: 'Run compliance & social schedules now',
        icon: Repeat,
        onSelect: () => {
          const count = generateDueRecurringTasks();
          if (count === 0) {
            showToast({
              title: 'No recurring tasks due',
              description: 'All active recurring rules are already up to date.',
              variant: 'info',
            });
          }
          onClose();
        },
      },
    ];

    if (authUser && isLiveMode) {
      quickActions.push({
        id: 'act-signout',
        section: 'Quick Actions',
        label: 'Sign out',
        subtitle: authUser.email || undefined,
        icon: LogOut,
        onSelect: () => {
          onClose();
          signOutUser();
        },
      });
    }

    const pages: PaletteItem[] = [
      { id: 'pg-dash', section: 'Pages', label: 'Master Dashboard', icon: LayoutDashboard, onSelect: () => { onNavigate('dashboard'); onClose(); } },
      { id: 'pg-my', section: 'Pages', label: 'My Workspace', icon: UserCircle2, onSelect: () => { onNavigate('my-workspace'); onClose(); } },
      { id: 'pg-tasks', section: 'Pages', label: 'All Tasks', icon: CheckSquare, onSelect: () => { onNavigate('tasks'); onClose(); } },
      { id: 'pg-app', section: 'Pages', label: 'Approvals', icon: ClipboardCheck, onSelect: () => { onNavigate('approvals'); onClose(); } },
      { id: 'pg-cal', section: 'Pages', label: 'Calendar', icon: Calendar, onSelect: () => { onNavigate('calendar'); onClose(); } },
      { id: 'pg-daily', section: 'Pages', label: 'Daily Summary', subtitle: 'Idle employees & stalled approvals', icon: FileBarChart2, onSelect: () => { onNavigate('daily-summary'); onClose(); } },
      { id: 'pg-team', section: 'Pages', label: 'Team Overview', icon: Users, onSelect: () => { onNavigate('team'); onClose(); } },
      { id: 'pg-notif', section: 'Pages', label: 'Notifications', icon: Bell, onSelect: () => { onNavigate('notifications'); onClose(); } },
      { id: 'pg-settings', section: 'Pages', label: 'Settings', subtitle: 'Workflow builder, recurring rules, companies', icon: Settings, onSelect: () => { onNavigate('settings'); onClose(); } },
    ];

    const companies: PaletteItem[] = sortCompanies(
      state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))
    ).map((c) => ({
        id: `comp-${c.id}`,
        section: 'Companies',
        label: c.name,
        subtitle: c.sector || c.shortCode,
        icon: Building2,
        accentColor: c.color,
        onSelect: () => {
          onNavigate('company', c.id);
          onClose();
        },
      }));

    const taskMatches: PaletteItem[] = filterAccessibleTasks(state.tasks, currentUser)
      .filter((t) =>
        q
          ? `${t.code} ${t.title} ${t.category} ${t.department}`.toLowerCase().includes(q)
          : true
      )
      .slice(0, q ? 12 : 6)
      .map((t) => ({
        id: `task-${t.id}`,
        section: 'Tasks',
        label: `${t.code} · ${t.title}`,
        subtitle: `${STATUS_META[t.status].label} · ${t.category}`,
        icon: CheckSquare,
        accentColor: STATUS_META[t.status].dotColor,
        onSelect: () => {
          onOpenTask(t.id);
          onClose();
        },
      }));

    const all = [...quickActions, ...pages, ...companies];
    const filtered = q
      ? all.filter((item) =>
          `${item.label} ${item.subtitle || ''} ${item.section}`.toLowerCase().includes(q)
        )
      : all;

    return [...filtered, ...taskMatches];
  }, [query, state, currentUser, authUser, isLiveMode, onClose, onNavigate, onOpenNewTask, onOpenTask, updateSettings, generateDueRecurringTasks, signOutUser, showToast]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const grouped = items.reduce<Record<string, PaletteItem[]>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  let runningIdx = -1;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center pt-[12vh] px-4">
      <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative z-10 w-full max-w-xl overflow-hidden rounded-2xl border border-[#ECEEF2] bg-white shadow-2xl shadow-slate-900/15 dark:border-[#1B1D24] dark:bg-[#111216]"
      >
        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-[#ECEEF2] px-4 py-3.5 dark:border-[#1B1D24]">
          <Search className="h-4 w-4 shrink-0 text-[#8C95A8]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a page, company, task code, or quick action..."
            className="w-full bg-transparent text-sm text-[#171923] placeholder:text-[#8C95A8] focus:outline-none dark:text-[#EEF0F4]"
          />
          <kbd className="hidden sm:inline-flex rounded border border-[#E2E4ED] bg-[#F7F8FB] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#647087] dark:border-[#2A3042] dark:bg-[#1D212E] dark:text-[#9AA3B5]">
            ESC
          </kbd>
        </div>

        {/* Results list */}
        <div className="custom-scrollbar max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#7B8396]">
              No matching commands, companies, or tasks found.
            </div>
          ) : (
            Object.entries(grouped).map(([section, list]) => (
              <div key={section}>
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8C95A8] dark:text-[#6E778C]">
                  {section}
                </p>
                <div className="space-y-0.5">
                  {list.map((item) => {
                    runningIdx += 1;
                    const idx = runningIdx;
                    const selected = idx === activeIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.onSelect}
                        className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F3F4F6] text-[#14151A] dark:bg-[#1B1D26] dark:text-[#EDEEF2]'
                            : 'text-[#4B5565] hover:bg-[#FAFAFB] dark:text-[#CBD5E1] dark:hover:bg-[#161820]'
                        }`}
                      >
                        <span
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#F3F4F8] dark:bg-[#1F2433]"
                          style={item.accentColor ? { color: item.accentColor } : undefined}
                        >
                          <Icon className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold">{item.label}</p>
                          {item.subtitle && (
                            <p className="truncate text-[11px] text-[#7B8396] dark:text-[#8E96AA]">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                        {selected && (
                          <span className="font-mono text-[10px] text-[#7B8396] dark:text-[#9AA3B5]">↵</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between border-t border-[#ECEEF2] bg-[#FAFAFB] px-4 py-2 text-[11px] text-[#8A909E] dark:border-[#1B1D24] dark:bg-[#0C0D10]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>Esc Close</span>
          </div>
          <span className="font-mono text-[10px]">⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}

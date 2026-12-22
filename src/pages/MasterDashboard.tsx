import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Clock, Plus } from 'lucide-react';
import {
  Area,
  AreaChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { NavPage } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  ACTION_LABELS,
  canAccessCompany,
  filterAccessibleTasks,
  sortCompanies,
  formatLongDate,
  formatShortDate,
  formatTime,
  getDateKeyInTz,
  getGreeting,
  getTodayDateKey,
  isTaskDueToday,
  isTaskOverdue,
  offsetDateKey,
} from '@/src/lib/utils';
import { Avatar, AvatarStack, CompanyMark, PrioritySignal, StatusLabel } from '@/src/components/ui/Primitives';

interface MasterDashboardProps {
  onOpenCompany: (companyId: string) => void;
  onOpenTask: (taskId: string) => void;
  onOpenNewTask: (preset?: { companyId?: string }) => void;
  onNavigate: (page: NavPage) => void;
}

export function MasterDashboard({ onOpenCompany, onOpenTask, onOpenNewTask, onNavigate }: MasterDashboardProps) {
  const { state, currentUser, getEmployee, getCompany } = useStore();
  const tz = state.settings.timezone;
  const todayKey = getTodayDateKey(tz);

  const activeTasks = useMemo(
    () => filterAccessibleTasks(state.tasks, currentUser).filter((t) => !t.archived),
    [state.tasks, currentUser]
  );

  const metrics = useMemo(() => {
    const tasks = activeTasks;
    const total = tasks.length;
    const pending = tasks.filter((t) => t.status === 'pending' || t.status === 'briefing' || t.status === 'on_hold').length;
    const inProgress = tasks.filter((t) => t.status === 'content_writing' || t.status === 'in_progress' || t.status === 'changes_required').length;
    const awaitingApproval = tasks.filter(
      (t) => t.status === 'under_review' || t.status === 'final_approval_pending'
    ).length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const overdue = tasks.filter((t) => isTaskOverdue(t, tz)).length;
    return { total, pending, inProgress, awaitingApproval, completed, overdue };
  }, [activeTasks, tz]);

  const companyCards = useMemo(() => {
    return sortCompanies(
      state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))
    ).map((company) => {
        const compTasks = activeTasks.filter((t) => t.companyId === company.id);
        const completed = compTasks.filter((t) => t.status === 'completed').length;
        const active = compTasks.filter((t) => t.status !== 'completed').length;
        const approvals = compTasks.filter(
          (t) => t.status === 'under_review' || t.status === 'final_approval_pending'
        ).length;
        const members = state.employees.filter((e) => e.companyIds.includes(company.id));
        const pct = compTasks.length === 0 ? 0 : Math.round((completed / compTasks.length) * 100);
        return { company, active, completed, total: compTasks.length, approvals, members, pct };
      });
  }, [state.companies, activeTasks, state.employees, currentUser]);

  // Semi-circular donut distribution data matching Reference 3 (Nexdo)
  const distributionData = useMemo(() => {
    const total = activeTasks.length || 1;
    const notStarted = activeTasks.filter((t) => t.status === 'briefing' || t.status === 'pending' || t.status === 'on_hold').length;
    const inProgress = activeTasks.filter((t) => t.status === 'content_writing' || t.status === 'in_progress' || t.status === 'changes_required').length;
    const onReview = activeTasks.filter((t) => t.status === 'under_review' || t.status === 'final_approval_pending').length;
    const done = activeTasks.filter((t) => t.status === 'completed' || t.status === 'approved').length;

    return [
      { name: 'Not started', value: notStarted, pct: Math.round((notStarted / total) * 100), color: '#60A5FA' },
      { name: 'In progress', value: inProgress, pct: Math.round((inProgress / total) * 100), color: '#7661E2' },
      { name: 'On review', value: onReview, pct: Math.round((onReview / total) * 100), color: '#F59E0B' },
      { name: 'Completed', value: done, pct: Math.round((done / total) * 100), color: '#22C55E' },
    ];
  }, [activeTasks]);

  // Weekly completion trend calculated from real tasks + activities
  const weeklyTrend = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => offsetDateKey(i - 6, todayKey));
    return days.map((dKey) => {
      const label = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' }).format(
        new Date(`${dKey}T12:00:00Z`)
      );
      const completedCount = state.activities.filter(
        (a) => a.action === 'task_completed' && getDateKeyInTz(a.timestamp, tz) === dKey
      ).length;
      const activeEvents = state.activities.filter((a) => getDateKeyInTz(a.timestamp, tz) === dKey).length;
      return { day: label, dateKey: dKey, completed: completedCount, activity: activeEvents };
    });
  }, [state.activities, todayKey, tz]);

  const todaysDeadlines = useMemo(
    () => activeTasks.filter((t) => isTaskDueToday(t, tz) || isTaskOverdue(t, tz)).slice(0, 6),
    [activeTasks, tz]
  );

  const pendingApprovals = useMemo(
    () =>
      activeTasks
        .filter((t) => t.status === 'final_approval_pending' || t.status === 'under_review')
        .slice(0, 4),
    [activeTasks]
  );

  const workloadRows = useMemo(() => {
    return state.employees
      .map((emp) => {
        const assigned = activeTasks.filter((t) => t.assignedToId === emp.id && t.status !== 'completed');
        const estRemaining = assigned.reduce((sum, t) => sum + Math.max(0, t.estimatedHours - t.actualHours), 0);
        return { emp, count: assigned.length, estRemaining: Number(estRemaining.toFixed(1)) };
      })
      .filter((r) => r.count > 0)
      .sort((a, b) => b.estRemaining - a.estRemaining)
      .slice(0, 6);
  }, [state.employees, activeTasks]);

  const recentActivities = useMemo(() => state.activities.slice(0, 7), [state.activities]);

  const kpiCards = [
    { label: 'Total tasks', value: metrics.total },
    { label: 'Pending', value: metrics.pending },
    { label: 'In progress', value: metrics.inProgress },
    { label: 'Awaiting approval', value: metrics.awaitingApproval },
    { label: 'Completed', value: metrics.completed },
    { label: 'Overdue', value: metrics.overdue },
  ];

  const firstName = currentUser.name.split(' ')[0];

  return (
    <div className="mx-auto max-w-[1400px] space-y-8 p-5 lg:p-8">
      {/* Greeting Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="flex items-center gap-3.5">
          {/* Lightweight geometric sync graphic */}
          <div
            className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#ECEEF2] bg-white shadow-xs dark:border-[#1B1D24] dark:bg-[#111216] animate-float-soft"
            aria-hidden="true"
          >
            <svg viewBox="0 0 36 36" className="h-7 w-7" fill="none">
              <circle cx="18" cy="18" r="13" stroke="#624CD4" strokeOpacity="0.22" strokeWidth="1.5" strokeDasharray="3 3" />
              <circle cx="18" cy="18" r="7.5" stroke="#0D9488" strokeOpacity="0.4" strokeWidth="1.5" />
              <circle cx="18" cy="18" r="2.6" fill="#624CD4" />
              <circle cx="18" cy="5" r="2" fill="#0D9488" />
              <circle cx="29" cy="24" r="1.8" fill="#7661E2" fillOpacity="0.7" />
              <circle cx="7" cy="24" r="1.6" fill="#F59E0B" fillOpacity="0.8" />
            </svg>
          </div>
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
              {getGreeting(tz)}, {firstName}
            </h2>
            <p className="mt-1 text-xs text-[#6B7280] dark:text-[#8E95A8]">
              {formatLongDate(todayKey)} · {companyCards.length} active workspaces
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('daily-summary')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EE] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#F5F6F8] dark:border-[#232630] dark:bg-[#13151B] dark:text-[#CBD5E1] dark:hover:bg-[#1A1D26] cursor-pointer"
          >
            Daily summary
            <ArrowRight className="h-3.5 w-3.5 text-[#8C92A3]" />
          </button>
          <button
            onClick={() => onOpenNewTask()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-3.5 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        </div>
      </motion.div>

      {/* Unified Minimalist Metric Strip */}
      <div className="grid grid-cols-2 divide-y divide-[#ECEEF2] overflow-hidden rounded-xl border border-[#ECEEF2] bg-white sm:grid-cols-3 sm:divide-x lg:grid-cols-6 lg:divide-y-0 dark:divide-[#1B1D24] dark:border-[#1B1D24] dark:bg-[#111216]">
        {kpiCards.map((kpi) => {
          const isAlert = kpi.label === 'Overdue' && kpi.value > 0;
          const isReview = kpi.label === 'Awaiting approval' && kpi.value > 0;
          return (
            <div key={kpi.label} className="px-5 py-4">
              <span className="block text-[11px] font-medium text-[#6B7280] dark:text-[#8E95A8]">{kpi.label}</span>
              <p
                className={`mt-1.5 font-display text-2xl font-semibold tracking-tight tabular-nums ${
                  isAlert
                    ? 'text-red-600 dark:text-red-400'
                    : isReview
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-[#14151A] dark:text-[#EDEEF2]'
                }`}
              >
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Six Company Overview Cards (Reference 3 Nexdo style) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Workspaces overview</h3>
          <button
            onClick={() => onNavigate('tasks')}
            className="text-xs font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
          >
            View all tasks
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {companyCards.map(({ company, active, completed, approvals, members, pct }, idx) => (
            <motion.button
              key={company.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.28), ease: [0.22, 1, 0.36, 1] }}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.99 }}
              onClick={() => onOpenCompany(company.id)}
              className="group flex flex-col justify-between rounded-xl border border-[#ECEEF2] bg-white p-5 text-left transition-shadow hover:border-[#D4D7E2] hover:shadow-md hover:shadow-slate-900/[0.04] dark:border-[#1B1D24] dark:bg-[#111216] dark:hover:border-[#2D303D] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CompanyMark company={company} size="md" />
                  <div className="min-w-0">
                    <h4 className="truncate font-display text-[14px] font-bold text-[#171923] group-hover:text-[#4F3BB8] transition-colors dark:text-[#EEF0F4] dark:group-hover:text-[#CFC6FD]">
                      {company.name}
                    </h4>
                    <p className="truncate text-[11px] text-[#7B8396] dark:text-[#8E96AA]">{company.sector}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#9AA2B5] transition-transform group-hover:translate-x-0.5 group-hover:text-[#624CD4]" />
              </div>

              <div className="my-3.5 flex items-center justify-between gap-3">
                <AvatarStack employees={members} max={4} />
                <div className="flex items-center gap-3 text-[11px] text-[#647087] tabular-nums dark:text-[#9AA3B5]">
                  <span>
                    <strong className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{active}</strong> active
                  </span>
                  <span>
                    <strong className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{completed}</strong> done
                  </span>
                  <span>
                    <strong className="font-semibold text-amber-600 dark:text-amber-400">{approvals}</strong> review
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#7B8396] dark:text-[#8E96AA]">Overall progress</span>
                  <span className="font-semibold text-[#171923] tabular-nums dark:text-[#EEF0F4]">{pct}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF4] dark:bg-[#232836]">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full"
                    style={{ backgroundColor: company.color }}
                  />
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      </section>

      {/* Main 12-column analytics grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 cols */}
        <div className="space-y-5 xl:col-span-8">
          {/* Today's Deadlines & Overdue table */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white overflow-hidden dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="flex items-center justify-between border-b border-[#F1F2F6] px-5 py-3.5 dark:border-[#1B1D24]">
              <div className="flex items-center gap-2">
                <Clock className="h-3.5 w-3.5 text-[#8C92A3]" />
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                  Today&apos;s deadlines &amp; overdue
                </h3>
              </div>
              <span className="text-xs text-[#7B8396] tabular-nums">{todaysDeadlines.length} items</span>
            </div>

            {todaysDeadlines.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#7B8396]">All deadlines are clear for today.</p>
            ) : (
              <div className="custom-scrollbar overflow-x-auto">
                <table className="w-full min-w-[580px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#F1F2F7] text-[11px] font-medium text-[#7B8396] dark:border-[#212533] dark:text-[#8E96AA]">
                      <th className="py-2 pl-4 pr-2">Task</th>
                      <th className="py-2 px-3">Company</th>
                      <th className="py-2 px-3">Deadline</th>
                      <th className="py-2 px-3">Priority</th>
                      <th className="py-2 pl-3 pr-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F5F9] dark:divide-[#202432]">
                    {todaysDeadlines.map((task) => {
                      const comp = getCompany(task.companyId);
                      const overdue = isTaskOverdue(task, tz);
                      return (
                        <tr
                          key={task.id}
                          onClick={() => onOpenTask(task.id)}
                          className="cursor-pointer transition-colors hover:bg-[#F8F9FC] dark:hover:bg-[#1A1E29]"
                        >
                          <td className="py-2.5 pl-4 pr-2">
                            <p className="truncate max-w-[240px] text-[13px] font-medium text-[#171923] dark:text-[#EEF0F4]">
                              {task.title}
                            </p>
                            <p className="font-mono text-[10px] text-[#8B93A7]">{task.code}</p>
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#4B5565] dark:text-[#CBD5E1]">
                            <div className="flex items-center gap-1.5">
                              <CompanyMark company={comp} size="xs" />
                              <span className="truncate max-w-[120px]">{comp?.shortCode}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-xs font-medium tabular-nums">
                            <span className={overdue ? 'text-red-600 dark:text-red-400' : 'text-[#4B5565] dark:text-[#CBD5E1]'}>
                              {formatShortDate(task.deadline)} {overdue ? '· Overdue' : '· Today'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <PrioritySignal priority={task.priority} />
                          </td>
                          <td className="py-2.5 pl-3 pr-4 text-right">
                            <StatusLabel status={task.status} compact />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Weekly completion trend + Pending approvals row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Weekly completion trend */}
            <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 dark:border-[#1B1D24] dark:bg-[#111216]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                  Weekly activity
                </h3>
                <span className="text-[11px] text-[#8C92A3]">Last 7 days</span>
              </div>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyTrend} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="northSyncLav" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#624CD4" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#624CD4" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#8C92A3' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8C92A3' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: state.settings.theme === 'dark' ? '#14151B' : '#FFFFFF',
                        border: '1px solid #ECEEF2',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="activity"
                      name="Recorded actions"
                      stroke="#624CD4"
                      strokeWidth={1.75}
                      fill="url(#northSyncLav)"
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed tasks"
                      stroke="#16A34A"
                      strokeWidth={1.75}
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Pending approvals (flat hairline list) */}
            <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 dark:border-[#1B1D24] dark:bg-[#111216]">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                  Pending approvals
                </h3>
                <button
                  onClick={() => onNavigate('approvals')}
                  className="text-xs font-medium text-[#6B7280] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:text-[#EDEEF2] cursor-pointer"
                >
                  Review all
                </button>
              </div>
              <div className="divide-y divide-[#F2F3F7] dark:divide-[#1B1D24]">
                {pendingApprovals.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#8C92A3]">All approvals are clear.</p>
                ) : (
                  pendingApprovals.map((task) => {
                    const comp = getCompany(task.companyId);
                    const owner = getEmployee(task.assignedToId);
                    return (
                      <button
                        key={task.id}
                        onClick={() => onOpenTask(task.id)}
                        className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:opacity-80 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar employee={owner} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-[#14151A] dark:text-[#EDEEF2]">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-[#8C92A3]">
                              {comp?.shortCode} · {owner?.name.split(' ')[0]}
                            </p>
                          </div>
                        </div>
                        <StatusLabel status={task.status} compact />
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Employee workload overview (clean open grid) */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                Team workload
              </h3>
              <button
                onClick={() => onNavigate('team')}
                className="text-xs font-medium text-[#6B7280] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:text-[#EDEEF2] cursor-pointer"
              >
                Full team
              </button>
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {workloadRows.map(({ emp, count, estRemaining }) => {
                const barPct = Math.min(100, Math.round((estRemaining / 20) * 100));
                return (
                  <div key={emp.id} className="space-y-2">
                    <div className="flex items-center gap-2.5">
                      <Avatar employee={emp} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[#14151A] dark:text-[#EDEEF2]">{emp.name}</p>
                        <p className="truncate text-[11px] text-[#8C92A3] tabular-nums">
                          {count} open · {estRemaining}h left
                        </p>
                      </div>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#ECEEF2] dark:bg-[#1E2028]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, barPct)}%`,
                          backgroundColor: estRemaining > 12 ? '#D97706' : '#14151A',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right 4 cols: Semi-circular Tasks progress arc + Recent Activity feed (Reference 3 Nexdo) */}
        <div className="space-y-5 xl:col-span-4">
          {/* Task Distribution Semi-Circular Donut */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 dark:border-[#1B1D24] dark:bg-[#111216]">
            <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">Tasks progress</h3>
            <div className="relative mt-2 h-[175px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="86%"
                    startAngle={180}
                    endAngle={0}
                    innerRadius={74}
                    outerRadius={90}
                    paddingAngle={2.5}
                    cornerRadius={4}
                  >
                    {distributionData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val ?? 0} tasks`, String(name ?? '')]}
                    contentStyle={{
                      backgroundColor: state.settings.theme === 'dark' ? '#14151B' : '#FFFFFF',
                      border: '1px solid #ECEEF2',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center text-center">
                <span className="text-[11px] font-medium text-[#8C92A3]">Total tasks</span>
                <span className="font-display text-2xl font-semibold text-[#14151A] tabular-nums dark:text-[#EDEEF2]">
                  {metrics.total}
                </span>
              </div>
            </div>

            <div className="mt-2 space-y-2 border-t border-[#F1F2F6] pt-3 dark:border-[#1B1D24]">
              {distributionData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    <span className="text-[#4B5565] dark:text-[#CBD5E1]">{item.name}</span>
                  </div>
                  <span className="font-medium text-[#14151A] tabular-nums dark:text-[#EDEEF2]">
                    {item.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Activity Feed (quiet hairline list) */}
          <div className="rounded-xl border border-[#ECEEF2] bg-white p-5 dark:border-[#1B1D24] dark:bg-[#111216]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">Latest activity</h3>
              <button
                onClick={() => onNavigate('daily-summary')}
                className="text-xs font-medium text-[#6B7280] hover:text-[#14151A] dark:text-[#8E95A8] dark:hover:text-[#EDEEF2] cursor-pointer"
              >
                See all
              </button>
            </div>

            <div className="divide-y divide-[#F2F3F7] dark:divide-[#1B1D24]">
              {recentActivities.map((act) => {
                const actor = getEmployee(act.actorId);
                const comp = getCompany(act.companyId);
                return (
                  <button
                    key={act.id}
                    onClick={() => onOpenTask(act.taskId)}
                    className="flex w-full items-start gap-3 py-2.5 text-left group cursor-pointer"
                  >
                    <Avatar employee={actor} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-snug text-[#4B5565] dark:text-[#A3AABF]">
                        <span className="font-medium text-[#14151A] group-hover:text-[#624CD4] dark:text-[#EDEEF2]">
                          {actor?.name || 'Team'}
                        </span>{' '}
                        · {ACTION_LABELS[act.action]}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#8C92A3]">
                        {comp?.shortCode} · {act.taskCode} · {formatTime(act.timestamp, tz)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FolderOpen,
  Hourglass,
  ListChecks,
  Plus,
} from 'lucide-react';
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
    const inProgress = tasks.filter((t) => t.status === 'in_progress' || t.status === 'changes_required').length;
    const awaitingApproval = tasks.filter(
      (t) => t.status === 'under_review' || t.status === 'final_approval_pending'
    ).length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    const overdue = tasks.filter((t) => isTaskOverdue(t, tz)).length;
    return { total, pending, inProgress, awaitingApproval, completed, overdue };
  }, [activeTasks, tz]);

  const companyCards = useMemo(() => {
    return state.companies
      .filter((c) => !c.archived && canAccessCompany(currentUser, c.id))
      .map((company) => {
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
    const inProgress = activeTasks.filter((t) => t.status === 'in_progress' || t.status === 'changes_required').length;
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
    { label: 'Total tasks', value: metrics.total, icon: ListChecks, tone: 'text-[#624CD4]', bg: 'bg-[#F4F2FE] dark:bg-[#7661E2]/15' },
    { label: 'Pending', value: metrics.pending, icon: FolderOpen, tone: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-50 dark:bg-blue-500/15' },
    { label: 'In progress', value: metrics.inProgress, icon: Hourglass, tone: 'text-[#7661E2] dark:text-[#B7A9FA]', bg: 'bg-[#F4F2FE] dark:bg-[#7661E2]/15' },
    { label: 'Awaiting approval', value: metrics.awaitingApproval, icon: ClipboardCheck, tone: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-500/15' },
    { label: 'Completed', value: metrics.completed, icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-500/15' },
    { label: 'Overdue', value: metrics.overdue, icon: AlertTriangle, tone: 'text-red-600 dark:text-red-400', bg: 'bg-red-50 dark:bg-red-500/15' },
  ];

  const firstName = currentUser.name.split(' ')[0];

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 p-4 lg:p-6">
      {/* Greeting Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-[#171923] dark:text-[#EEF0F4]">
            {getGreeting(tz)}, {firstName}
          </h2>
          <p className="mt-0.5 text-sm text-[#647087] dark:text-[#9AA3B5]">
            {formatLongDate(todayKey)} · Live overview across {companyCards.length} active companies
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => onNavigate('daily-summary')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E7EF] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] transition-colors hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#CBD5E1] dark:hover:bg-[#1C202D] cursor-pointer"
          >
            Open daily summary
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => onOpenNewTask()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#624CD4] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#533FC0] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add task
          </button>
        </div>
      </div>

      {/* 6 Live Overview KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#647087] dark:text-[#9AA3B5]">{kpi.label}</span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${kpi.bg}`}>
                  <Icon className={`h-3.5 w-3.5 ${kpi.tone}`} />
                </span>
              </div>
              <p className="mt-2.5 font-display text-2xl font-bold tracking-tight text-[#171923] tabular-nums dark:text-[#EEF0F4]">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Six Company Overview Cards (Reference 3 Nexdo style) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Companies overview</h3>
          <button
            onClick={() => onNavigate('tasks')}
            className="text-xs font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
          >
            View all tasks
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {companyCards.map(({ company, active, completed, approvals, members, pct }) => (
            <button
              key={company.id}
              onClick={() => onOpenCompany(company.id)}
              className="group flex flex-col justify-between rounded-xl border border-[#E6E7EF] bg-white p-4 text-left transition-all hover:border-[#C5C9DE] hover:shadow-sm dark:border-[#242938] dark:bg-[#151821] dark:hover:border-[#3A4258] cursor-pointer"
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
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: company.color }}
                  />
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Main 12-column analytics grid */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 cols */}
        <div className="space-y-5 xl:col-span-8">
          {/* Today's Deadlines & Overdue table */}
          <div className="rounded-xl border border-[#E6E7EF] bg-white overflow-hidden dark:border-[#242938] dark:bg-[#151821]">
            <div className="flex items-center justify-between border-b border-[#F0F1F6] px-4 py-3 dark:border-[#212533]">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[#624CD4]" />
                <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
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
            <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                  Weekly activity &amp; completions
                </h3>
                <span className="text-[11px] text-[#7B8396]">Last 7 days</span>
              </div>
              <div className="h-[195px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyTrend} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
                    <defs>
                      <linearGradient id="norfolkLav" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#7661E2" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#7661E2" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#8B93A7' }} axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8B93A7' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: state.settings.theme === 'dark' ? '#1A1E29' : '#FFFFFF',
                        border: '1px solid #E6E7EF',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="activity"
                      name="Recorded actions"
                      stroke="#7661E2"
                      strokeWidth={2}
                      fill="url(#norfolkLav)"
                    />
                    <Area
                      type="monotone"
                      dataKey="completed"
                      name="Completed tasks"
                      stroke="#22C55E"
                      strokeWidth={2}
                      fillOpacity={0}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Pending approvals */}
            <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                  Pending approvals
                </h3>
                <button
                  onClick={() => onNavigate('approvals')}
                  className="text-xs font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
                >
                  Review all
                </button>
              </div>
              <div className="space-y-2.5">
                {pendingApprovals.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[#7B8396]">No tasks awaiting approval right now.</p>
                ) : (
                  pendingApprovals.map((task) => {
                    const comp = getCompany(task.companyId);
                    const owner = getEmployee(task.assignedToId);
                    return (
                      <button
                        key={task.id}
                        onClick={() => onOpenTask(task.id)}
                        className="flex w-full items-center justify-between gap-3 rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] p-2.5 text-left transition-colors hover:border-[#C5C9DE] dark:border-[#232836] dark:bg-[#191D28] cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar employee={owner} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">
                              {task.title}
                            </p>
                            <p className="text-[11px] text-[#7B8396] dark:text-[#8E96AA]">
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

          {/* Employee workload overview */}
          <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">
                Team workload overview
              </h3>
              <button
                onClick={() => onNavigate('team')}
                className="text-xs font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
              >
                Full team view
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {workloadRows.map(({ emp, count, estRemaining }) => {
                const barPct = Math.min(100, Math.round((estRemaining / 20) * 100));
                return (
                  <div
                    key={emp.id}
                    className="rounded-lg border border-[#ECEEF4] bg-[#FAFBFD] p-3 dark:border-[#232836] dark:bg-[#181B25]"
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar employee={emp} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{emp.name}</p>
                        <p className="truncate text-[10px] text-[#7B8396] dark:text-[#8E96AA]">{emp.role}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-[#647087] dark:text-[#9AA3B5]">{count} open tasks</span>
                      <span className="font-semibold text-[#171923] dark:text-[#EEF0F4]">{estRemaining}h left</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6E8F0] dark:bg-[#262B3A]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(8, barPct)}%`,
                          backgroundColor: estRemaining > 12 ? '#F59E0B' : '#7661E2',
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
          <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
            <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Tasks progress</h3>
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
                    innerRadius={72}
                    outerRadius={94}
                    paddingAngle={3}
                    cornerRadius={5}
                  >
                    {distributionData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} stroke="none" />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${val ?? 0} tasks`, String(name ?? '')]}
                    contentStyle={{
                      backgroundColor: state.settings.theme === 'dark' ? '#1A1E29' : '#FFFFFF',
                      border: '1px solid #E6E7EF',
                      borderRadius: '10px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-x-0 bottom-5 flex flex-col items-center text-center">
                <span className="text-[11px] font-medium text-[#7B8396] dark:text-[#8E96AA]">Total tasks</span>
                <span className="font-display text-2xl font-bold text-[#171923] tabular-nums dark:text-[#EEF0F4]">
                  {metrics.total}
                </span>
              </div>
            </div>

            <div className="mt-2 space-y-2 border-t border-[#F0F1F6] pt-3 dark:border-[#212533]">
              {distributionData.map((item) => (
                <div key={item.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: item.color }} />
                    <span className="text-[#4B5565] dark:text-[#CBD5E1]">{item.name}</span>
                  </div>
                  <span className="font-semibold text-[#171923] tabular-nums dark:text-[#EEF0F4]">
                    {item.pct}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Activity Feed (Reference 3 Nexdo timeline) */}
          <div className="rounded-xl border border-[#E6E7EF] bg-white p-4 dark:border-[#242938] dark:bg-[#151821]">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#171923] dark:text-[#EEF0F4]">Latest activity</h3>
              <button
                onClick={() => onNavigate('daily-summary')}
                className="text-xs font-medium text-[#624CD4] hover:underline dark:text-[#B7A9FA] cursor-pointer"
              >
                See all
              </button>
            </div>

            <div className="space-y-4">
              {recentActivities.map((act, idx) => {
                const actor = getEmployee(act.actorId);
                const comp = getCompany(act.companyId);
                const isLast = idx === recentActivities.length - 1;
                return (
                  <div key={act.id} className="relative flex gap-3">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-3.5 top-8 bottom-[-16px] w-px border-l border-dashed border-[#D6DAE6] dark:border-[#2C3346]"
                      />
                    )}
                    <Avatar employee={actor} size="sm" />
                    <button
                      onClick={() => onOpenTask(act.taskId)}
                      className="min-w-0 flex-1 text-left group cursor-pointer"
                    >
                      <p className="text-xs leading-snug text-[#334155] dark:text-[#CBD5E1]">
                        <span className="font-semibold text-[#171923] group-hover:text-[#624CD4] dark:text-[#EEF0F4]">
                          {actor?.name || 'Team'}
                        </span>{' '}
                        · {ACTION_LABELS[act.action]}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#7B8396] dark:text-[#8E96AA]">
                        {comp?.name} · {act.taskCode} · {formatTime(act.timestamp, tz)}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

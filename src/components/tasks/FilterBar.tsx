import React, { useState } from 'react';
import { Archive, Bookmark, BookmarkPlus, Filter, Globe, Lock, RotateCcw, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { INITIAL_FILTERS, TaskFilters } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { canAccessCompany, DEPARTMENTS, sortCompanies, STATUS_META, STATUS_ORDER } from '@/src/lib/utils';

interface FilterBarProps {
  filters: TaskFilters;
  onChange: (next: TaskFilters) => void;
  lockCompanyId?: string;
}

export function FilterBar({ filters, onChange, lockCompanyId }: FilterBarProps) {
  const { state, currentUser, saveFilterView, deleteFilterView } = useStore();
  const [expanded, setExpanded] = useState(false);
  const [savingView, setSavingView] = useState(false);
  const [viewName, setViewName] = useState('');
  const [viewShared, setViewShared] = useState(true);

  const quickTabs: Array<{ id: TaskFilters['quickFilter']; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'my_tasks', label: 'My Tasks' },
    { id: 'due_today', label: 'Due Today' },
    { id: 'overdue', label: 'Overdue' },
    { id: 'awaiting_approval', label: 'Awaiting Approval' },
    { id: 'recently_updated', label: 'Recently Updated' },
  ];

  const activeAdvancedCount = [
    !lockCompanyId && filters.companyId !== 'all',
    filters.employeeId !== 'all',
    filters.department !== 'all',
    filters.category !== 'all',
    filters.status !== 'all',
    filters.priority !== 'all',
    filters.requestedById !== 'all',
    filters.reviewerId !== 'all',
    Boolean(filters.deadlineFrom),
    Boolean(filters.deadlineTo),
    Boolean(filters.showArchived),
  ].filter(Boolean).length;

  const set = <K extends keyof TaskFilters>(key: K, value: TaskFilters[K]) => {
    onChange({ ...filters, [key]: value });
  };

  const resetAll = () => {
    onChange({ ...INITIAL_FILTERS, companyId: lockCompanyId || 'all' });
  };

  const visibleSavedViews = state.savedViews.filter(
    (v) => v.shared || v.createdById === currentUser.id || currentUser.permissions.canManageUsers
  );

  const handleSaveView = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewName.trim()) return;
    saveFilterView(viewName, filters, viewShared);
    setViewName('');
    setSavingView(false);
  };

  return (
    <div className="space-y-3">
      {/* Saved views strip */}
      {(visibleSavedViews.length > 0 || savingView) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7B8396] mr-1">
            <Bookmark className="h-3 w-3" /> Views:
          </span>
          {visibleSavedViews.map((sv) => {
            const canDelete =
              sv.createdById === currentUser.id ||
              currentUser.permissions.canManageUsers ||
              currentUser.role === 'Director';
            return (
              <div
                key={sv.id}
                className="inline-flex items-center rounded-lg border border-[#E6E7EF] bg-white text-[11px] transition-colors hover:border-[#C9C1F6] dark:border-[#262B3A] dark:bg-[#151821]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...INITIAL_FILTERS,
                      ...sv.filters,
                      companyId: lockCompanyId || sv.filters.companyId || 'all',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 font-medium text-[#334155] hover:text-[#4F3BB8] dark:text-[#CBD5E1] dark:hover:text-[#CFC6FD] cursor-pointer"
                  title={`Apply "${sv.name}" (${sv.shared ? 'Shared view' : 'Personal view'})`}
                >
                  {sv.shared ? (
                    <Globe className="h-3 w-3 text-[#624CD4]" />
                  ) : (
                    <Lock className="h-3 w-3 text-[#8B93A7]" />
                  )}
                  <span>{sv.name}</span>
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => deleteFilterView(sv.id)}
                    className="pr-2 pl-0.5 py-1 text-[#A0A8BA] hover:text-red-500 cursor-pointer"
                    aria-label={`Delete view ${sv.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {savingView && (
        <form
          onSubmit={handleSaveView}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-[#D3CCF8] bg-[#F8F6FF] p-2.5 dark:border-[#7661E2]/40 dark:bg-[#7661E2]/12"
        >
          <input
            type="text"
            autoFocus
            required
            value={viewName}
            onChange={(e) => setViewName(e.target.value)}
            placeholder="Name this filter view (e.g. Compliance Due This Week)"
            className="flex-1 min-w-[200px] rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1C202D]"
          />
          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4B5565] dark:text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={viewShared}
              onChange={(e) => setViewShared(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#624CD4]"
            />
            Share with team
          </label>
          <button
            type="submit"
            className="rounded-lg bg-[#624CD4] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#533FC0] cursor-pointer"
          >
            Save view
          </button>
          <button
            type="button"
            onClick={() => setSavingView(false)}
            className="rounded-lg px-2 py-1.5 text-xs text-[#647087] hover:bg-white cursor-pointer"
          >
            Cancel
          </button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Quick filter segmented tabs */}
        <div className="flex items-center gap-0.5 overflow-x-auto rounded-lg border border-[#ECEEF2] bg-[#FAFAFB] p-0.5 dark:border-[#1B1D24] dark:bg-[#0C0D10]">
          {quickTabs.map((tab) => {
            const active = filters.quickFilter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => set('quickFilter', tab.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#14151A] shadow-xs dark:bg-[#181A22] dark:text-[#EDEEF2]'
                    : 'text-[#8A909E] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search + Filter expand */}
        <div className="flex items-center gap-2">
          <div className="relative w-44 sm:w-52">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8C95A8]" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => set('search', e.target.value)}
              placeholder="Filter tasks..."
              className="w-full rounded-lg border border-[#E6E7EF] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#171923] placeholder:text-[#8C95A8] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#EEF0F4]"
            />
          </div>

          <button
            onClick={() => setExpanded((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              expanded || activeAdvancedCount > 0
                ? 'border-[#C9C1F6] bg-[#F4F2FE] text-[#4F3BB8] dark:border-[#7661E2]/40 dark:bg-[#7661E2]/18 dark:text-[#CFC6FD]'
                : 'border-[#E6E7EF] bg-white text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#9CA5B8]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeAdvancedCount > 0 && (
              <span className="rounded bg-[#624CD4] px-1.5 text-[10px] font-semibold text-white tabular-nums">
                {activeAdvancedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => set('showArchived', !filters.showArchived)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filters.showArchived
                ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300'
                : 'border-[#E6E7EF] bg-white text-[#4B5565] hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#9CA5B8]'
            }`}
            title="Show or hide archived tasks"
          >
            <Archive className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{filters.showArchived ? 'Archived shown' : 'Show archived'}</span>
          </button>

          <button
            type="button"
            onClick={() => setSavingView((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E7EF] bg-white px-2.5 py-1.5 text-xs font-medium text-[#4B5565] transition-colors hover:border-[#C9C1F6] hover:bg-[#F4F2FE] hover:text-[#4F3BB8] whitespace-nowrap dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#9CA5B8] cursor-pointer"
            title="Save current filters as a named view"
          >
            <BookmarkPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save view</span>
          </button>

          {(activeAdvancedCount > 0 || filters.search || filters.quickFilter !== 'all') && (
            <button
              onClick={resetAll}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[#647087] hover:text-[#171923] dark:text-[#9AA3B5] dark:hover:text-[#EEF0F4] cursor-pointer"
              title="Reset all filters"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable multi-filter panel */}
      {expanded && (
        <div className="rounded-xl border border-[#ECEEF2] bg-white p-4 dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold text-[#14151A] dark:text-[#EDEEF2]">
            <Filter className="h-3.5 w-3.5 text-[#8A909E]" />
            <span>Combine multiple filters</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {!lockCompanyId && (
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Company</span>
                <select
                  value={filters.companyId}
                  onChange={(e) => set('companyId', e.target.value)}
                  className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
                >
                  <option value="all">All companies</option>
                  {sortCompanies(state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Assigned To</span>
              <select
                value={filters.employeeId}
                onChange={(e) => set('employeeId', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">All employees</option>
                {state.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Department</span>
              <select
                value={filters.department}
                onChange={(e) => set('department', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">All departments</option>
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Category</span>
              <select
                value={filters.category}
                onChange={(e) => set('category', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">All categories</option>
                {state.categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Status</span>
              <select
                value={filters.status}
                onChange={(e) => set('status', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">All statuses</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Priority</span>
              <select
                value={filters.priority}
                onChange={(e) => set('priority', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">All priorities</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Requested By</span>
              <select
                value={filters.requestedById}
                onChange={(e) => set('requestedById', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">Anyone</option>
                {state.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Approver / Reviewer</span>
              <select
                value={filters.reviewerId}
                onChange={(e) => set('reviewerId', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="all">Anyone</option>
                {state.employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Deadline From</span>
              <input
                type="date"
                value={filters.deadlineFrom}
                onChange={(e) => set('deadlineFrom', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[#647087] dark:text-[#9AA3B5]">Deadline To</span>
              <input
                type="date"
                value={filters.deadlineTo}
                onChange={(e) => set('deadlineTo', e.target.value)}
                className="w-full rounded-lg border border-[#E6E7EF] bg-[#F8F9FC] px-2.5 py-1.5 text-xs text-[#171923] focus:border-[#7661E2] focus:outline-none dark:border-[#262B3A] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

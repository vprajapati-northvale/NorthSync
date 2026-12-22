import React, { useMemo, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Loader2, PauseCircle, RefreshCw, X } from 'lucide-react';
import { Task } from '@/src/types/models';
import { CalendarSyncScope, useStore } from '@/src/context/StoreContext';
import {
  clearCalendarAccessToken,
  connectGoogleCalendar,
  getCalendarAccessToken,
} from '@/src/lib/firebase';
import { CalendarAuthError, CalendarSyncResult, syncTasksToGoogleCalendar } from '@/src/lib/googleCalendar';
import { formatDateTime, formatShortDate } from '@/src/lib/utils';
import { CompanyMark } from '@/src/components/ui/Primitives';

interface CalendarSyncModalProps {
  open: boolean;
  onClose: () => void;
  tasks: Task[];
  heading?: string;
  showAutoSyncControls?: boolean;
}

export function CalendarSyncModal({
  open,
  onClose,
  tasks,
  heading = 'Sync to Google Calendar',
  showAutoSyncControls = true,
}: CalendarSyncModalProps) {
  const {
    state,
    getCompany,
    showToast,
    isDemoMode,
    calendarAutoSync,
    calendarSyncScope,
    calendarLastSyncedAt,
    enableCalendarAutoSync,
    disableCalendarAutoSync,
    setCalendarSyncScope,
    markCalendarSynced,
    notifyCalendarConnected,
  } = useStore();

  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState(false);
  const [result, setResult] = useState<CalendarSyncResult | null>(null);
  const [wantAutoSync, setWantAutoSync] = useState(calendarAutoSync);
  const [scopeDraft, setScopeDraft] = useState<CalendarSyncScope>(calendarSyncScope);

  const eligibleTasks = useMemo(
    () => tasks.filter((t) => !t.archived && Boolean(t.deadline || t.startDate)),
    [tasks]
  );

  const hasToken = Boolean(getCalendarAccessToken());

  if (!open) return null;

  const handleClose = () => {
    if (syncing) return;
    setError(null);
    setResult(null);
    setNeedsReconnect(false);
    setProgress({ done: 0, total: 0 });
    onClose();
  };

  const runSyncWithToken = async (token: string) => {
    setSyncing(true);
    setError(null);
    setResult(null);
    setNeedsReconnect(false);
    setProgress({ done: 0, total: eligibleTasks.length });
    try {
      const res = await syncTasksToGoogleCalendar(
        token,
        eligibleTasks,
        state.companies,
        state.settings.timezone,
        (done, total) => setProgress({ done, total })
      );
      markCalendarSynced();
      setResult(res);
      if (res.failed.length === 0) {
        showToast({
          title: 'Synced to Google Calendar',
          description: `${res.created} added, ${res.updated} updated.`,
          variant: 'success',
        });
      }
    } catch (err) {
      if (err instanceof CalendarAuthError) {
        clearCalendarAccessToken();
        setNeedsReconnect(true);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sync with Google Calendar.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleConfirmSync = async () => {
    if (isDemoMode) {
      setError('Sign in with your Google account to sync tasks to your real Google Calendar.');
      return;
    }

    if (showAutoSyncControls && wantAutoSync && !calendarAutoSync) {
      setConnecting(true);
      setError(null);
      try {
        const ok = await enableCalendarAutoSync(scopeDraft, true);
        if (ok) {
          onClose();
        }
      } finally {
        setConnecting(false);
      }
      return;
    }

    if (showAutoSyncControls && wantAutoSync && scopeDraft !== calendarSyncScope) {
      setCalendarSyncScope(scopeDraft);
    }

    if (eligibleTasks.length === 0) return;

    let token = getCalendarAccessToken();
    if (!token || needsReconnect) {
      setConnecting(true);
      setError(null);
      try {
        token = await connectGoogleCalendar();
        notifyCalendarConnected();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google Calendar connection was cancelled.');
        setConnecting(false);
        return;
      } finally {
        setConnecting(false);
      }
    }
    await runSyncWithToken(token);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="calendar-sync-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[#ECEEF2] bg-white shadow-2xl shadow-slate-900/15 dark:border-[#1F222C] dark:bg-[#111216]"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#ECEEF2] px-6 py-4 dark:border-[#1B1D24]">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4F2FE] text-[#624CD4] dark:bg-[#7661E2]/15 dark:text-[#B7A9FA]">
              <Calendar className="h-4 w-4" />
            </span>
            <div>
              <h3 id="calendar-sync-title" className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                {heading}
              </h3>
              <p className="text-[11px] text-[#6B7280] dark:text-[#8E95A8]">
                {calendarLastSyncedAt
                  ? `Last synced ${formatDateTime(calendarLastSyncedAt, state.settings.timezone)}`
                  : 'Review what will be added or updated in your primary Google Calendar.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={syncing}
            className="rounded-lg p-1.5 text-[#8A909E] hover:bg-[#F4F5F8] hover:text-[#14151A] disabled:opacity-40 dark:hover:bg-[#1A1D26] dark:hover:text-[#EDEEF2] cursor-pointer"
            aria-label="Close calendar sync dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-6 py-5">
          {result ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-500/25 dark:bg-emerald-500/10">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="text-xs text-emerald-900 dark:text-emerald-200">
                  <p className="font-semibold">Sync complete</p>
                  <p className="mt-0.5 text-emerald-800/85 dark:text-emerald-300/85">
                    {result.created} event{result.created === 1 ? '' : 's'} created · {result.updated} updated
                    {result.failed.length > 0 ? ` · ${result.failed.length} failed` : ''}.
                  </p>
                </div>
              </div>
              {result.failed.length > 0 && (
                <div className="custom-scrollbar max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-red-200/80 bg-red-50/60 p-3 dark:border-red-500/25 dark:bg-red-500/10">
                  {result.failed.map((f) => (
                    <p key={f.taskCode} className="text-[11px] text-red-700 dark:text-red-300">
                      <span className="font-mono font-semibold">{f.taskCode}</span>: {f.error}
                    </p>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Auto-sync toggle panel */}
              {showAutoSyncControls && (
                <div className="rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] p-3.5 space-y-3 dark:border-[#1F222C] dark:bg-[#0D0E12]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                        Auto-sync deadline changes
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6B7280] dark:text-[#8E95A8]">
                        Automatically create, update, reschedule, and remove archived task events while connected.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={wantAutoSync}
                      onClick={() => setWantAutoSync((v) => !v)}
                      className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        wantAutoSync ? 'bg-[#624CD4]' : 'bg-[#D6DAE6] dark:bg-[#2A2F3D]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                          wantAutoSync ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </button>
                  </div>

                  {wantAutoSync && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEEF2] pt-2.5 dark:border-[#1F222C]">
                      <span className="text-[11px] text-[#6B7280] dark:text-[#8E95A8]">Scope:</span>
                      {[
                        { id: 'my_tasks' as const, label: 'My tasks only' },
                        { id: 'all_accessible' as const, label: 'All accessible tasks' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setScopeDraft(opt.id)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            scopeDraft === opt.id
                              ? 'bg-[#14151A] text-white dark:bg-[#EDEEF2] dark:text-[#0C0D10]'
                              : 'border border-[#E5E7EE] bg-white text-[#4B5565] hover:text-[#14151A] dark:border-[#232630] dark:bg-[#15171E] dark:text-[#9AA3B5]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {calendarAutoSync && (
                    <div className="flex items-center justify-between border-t border-[#ECEEF2] pt-2.5 text-[11px] dark:border-[#1F222C]">
                      <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        Auto-sync is currently enabled
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          disableCalendarAutoSync();
                          setWantAutoSync(false);
                        }}
                        className="inline-flex items-center gap-1 font-medium text-[#6B7280] hover:text-red-600 dark:text-[#8E95A8] dark:hover:text-red-400 cursor-pointer"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        Pause
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#14151A] dark:text-[#EDEEF2]">
                  {eligibleTasks.length} scheduled task{eligibleTasks.length === 1 ? '' : 's'} ready
                </span>
                <span className="text-[11px] text-[#8A909E]">
                  Existing events update in place
                </span>
              </div>

              <div className="custom-scrollbar max-h-48 divide-y divide-[#F1F2F6] overflow-y-auto rounded-xl border border-[#ECEEF2] bg-[#FAFAFB] dark:divide-[#1B1D24] dark:border-[#1F222C] dark:bg-[#0D0E12]">
                {eligibleTasks.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-[#8A909E]">
                    No scheduled tasks with deadlines found in this view.
                  </p>
                ) : (
                  eligibleTasks.slice(0, 40).map((task) => {
                    const comp = getCompany(task.companyId);
                    const dateLabel = formatShortDate(task.deadline || task.startDate);
                    const timed = typeof task.scheduledHour === 'number';
                    return (
                      <div key={task.id} className="flex items-center gap-3 px-3.5 py-2">
                        <CompanyMark company={comp} size="xs" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-[#14151A] dark:text-[#EDEEF2]">
                            <span className="mr-1.5 font-mono text-[10px] text-[#8A909E]">{task.code}</span>
                            {task.title}
                          </p>
                          <p className="text-[10px] text-[#8A909E]">{comp?.name || 'Company'}</p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-[#6B7280] tabular-nums dark:text-[#8E95A8]">
                          {dateLabel}
                          {timed ? ` · ${String(task.scheduledHour).padStart(2, '0')}:00` : ''}
                        </span>
                      </div>
                    );
                  })
                )}
                {eligibleTasks.length > 40 && (
                  <p className="px-3.5 py-2 text-center text-[11px] text-[#8A909E]">
                    + {eligibleTasks.length - 40} more scheduled tasks
                  </p>
                )}
              </div>

              {!hasToken && !isDemoMode && (
                <p className="text-[11px] text-[#6B7280] dark:text-[#8E95A8]">
                  You&apos;ll be asked to confirm Google Calendar permission in a popup. Access stays in memory only and clears when you sign out.
                </p>
              )}

              {syncing && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[#6B7280] dark:text-[#8E95A8]">
                    <span className="inline-flex items-center gap-1.5">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#624CD4]" />
                      Syncing events...
                    </span>
                    <span className="tabular-nums">
                      {progress.done}/{progress.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEEF2] dark:bg-[#1E2028]">
                    <div
                      className="h-full rounded-full bg-[#624CD4] transition-all duration-150"
                      style={{
                        width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-200/80 bg-red-50/70 p-3 text-xs text-red-700 dark:border-red-500/25 dark:bg-red-500/10 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#ECEEF2] bg-[#FCFCFD] px-6 py-3.5 dark:border-[#1B1D24] dark:bg-[#0E0F13]">
          {result ? (
            <button
              type="button"
              onClick={handleClose}
              className="rounded-lg bg-[#14151A] px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
            >
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                disabled={syncing || connecting}
                className="rounded-lg border border-[#E5E7EE] bg-white px-3.5 py-2 text-xs font-medium text-[#4B5565] hover:bg-[#F4F5F8] disabled:opacity-50 dark:border-[#232630] dark:bg-[#15171E] dark:text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSync}
                disabled={syncing || connecting || (!wantAutoSync && eligibleTasks.length === 0)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#14151A] px-4 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
              >
                {connecting || syncing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : needsReconnect ? (
                  <RefreshCw className="h-3.5 w-3.5" />
                ) : (
                  <Calendar className="h-3.5 w-3.5" />
                )}
                {connecting
                  ? 'Connecting...'
                  : syncing
                    ? 'Syncing...'
                    : showAutoSyncControls && wantAutoSync && !calendarAutoSync
                      ? hasToken
                        ? 'Enable auto-sync & sync'
                        : 'Connect & enable auto-sync'
                      : needsReconnect
                        ? 'Reconnect & sync'
                        : hasToken
                          ? `Sync now (${eligibleTasks.length})`
                          : `Connect & sync (${eligibleTasks.length})`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { Calendar, Loader2, RefreshCw } from 'lucide-react';
import { useStore } from '@/src/context/StoreContext';

interface CalendarSyncButtonProps {
  onOpenModal: () => void;
  compact?: boolean;
}

export function CalendarSyncButton({ onOpenModal, compact = false }: CalendarSyncButtonProps) {
  const {
    calendarAutoSync,
    calendarConnected,
    calendarSyncing,
    calendarNeedsReconnect,
    reconnectGoogleCalendar,
    isDemoMode,
  } = useStore();

  const needsReconnect = !isDemoMode && calendarAutoSync && (!calendarConnected || calendarNeedsReconnect);
  const isLiveAuto = !isDemoMode && calendarAutoSync && calendarConnected;

  if (needsReconnect) {
    return (
      <button
        type="button"
        onClick={() => reconnectGoogleCalendar()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300 dark:hover:bg-amber-500/20 cursor-pointer"
        title="Reconnect Google Calendar to resume automatic deadline syncing"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        <span>{compact ? 'Reconnect' : 'Reconnect Calendar'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenModal}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
        isLiveAuto
          ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/80 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300'
          : 'border-[#E6E7EF] bg-white text-[#14151A] hover:border-[#C5C9DE] hover:bg-[#F7F8FA] dark:border-[#242938] dark:bg-[#151821] dark:text-[#EDEEF2] dark:hover:bg-[#1C202D]'
      }`}
      title={
        isLiveAuto
          ? 'Automatic Google Calendar sync is active — click to manage'
          : 'Sync deadlines to Google Calendar'
      }
    >
      {calendarSyncing ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#624CD4]" />
      ) : isLiveAuto ? (
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
      ) : (
        <Calendar className="h-3.5 w-3.5 text-[#624CD4] dark:text-[#A99BF8]" />
      )}
      <span>
        {calendarSyncing
          ? 'Syncing...'
          : isLiveAuto
            ? compact
              ? 'Auto-sync on'
              : 'Calendar auto-sync on'
            : compact
              ? 'Sync Calendar'
              : 'Sync to Google Calendar'}
      </span>
    </button>
  );
}

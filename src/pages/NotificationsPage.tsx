import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  AtSign,
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  RotateCcw,
  UserPlus,
} from 'lucide-react';
import { NotificationItem } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { formatDateTime } from '@/src/lib/utils';
import { EmptyState } from '@/src/components/ui/Primitives';

interface NotificationsPageProps {
  onOpenTask: (taskId: string) => void;
}

export function NotificationsPage({ onOpenTask }: NotificationsPageProps) {
  const { state, currentUser, markNotificationRead, markAllNotificationsRead } = useStore();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const tz = state.settings.timezone;

  const list = useMemo(() => {
    const mine = state.notifications
      .filter((n) => n.recipientId === currentUser.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return filter === 'unread' ? mine.filter((n) => !n.read) : mine;
  }, [state.notifications, currentUser.id, filter]);

  const unreadCount = state.notifications.filter((n) => n.recipientId === currentUser.id && !n.read).length;

  const iconForType = (type: NotificationItem['type']) => {
    switch (type) {
      case 'assignment':
      case 'handover':
        return <UserPlus className="h-4 w-4 text-[#624CD4]" />;
      case 'approval_requested':
        return <ClipboardCheck className="h-4 w-4 text-amber-600" />;
      case 'approval_received':
        return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
      case 'changes_requested':
        return <RotateCcw className="h-4 w-4 text-red-500" />;
      case 'mention':
        return <AtSign className="h-4 w-4 text-blue-600" />;
      case 'blocked':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case 'overdue':
      case 'deadline':
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
      default:
        return <MessageSquare className="h-4 w-4 text-slate-500" />;
    }
  };

  return (
    <div className="mx-auto max-w-[960px] space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#171923] dark:text-[#EEF0F4]">Notifications</h2>
          <p className="mt-0.5 text-xs text-[#647087] dark:text-[#9AA3B5]">
            {unreadCount} unread updates for {currentUser.name}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#EEF0F5] p-1 dark:bg-[#191D28]">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                filter === 'all' ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]' : 'text-[#647087]'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                filter === 'unread' ? 'bg-white text-[#171923] shadow-xs dark:bg-[#252A39] dark:text-[#EEF0F4]' : 'text-[#647087]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllNotificationsRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6E7EF] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F5F6FA] dark:border-[#262B3A] dark:bg-[#151821] dark:text-[#CBD5E1] cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="New task assignments, handovers, approvals, mentions, and blockers will appear here automatically."
        />
      ) : (
        <div className="space-y-2">
          {list.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                markNotificationRead(n.id);
                if (n.taskId) onOpenTask(n.taskId);
              }}
              className={`flex w-full items-start gap-3.5 rounded-xl border p-4 text-left transition-colors cursor-pointer ${
                n.read
                  ? 'border-[#ECEEF4] bg-white hover:bg-[#FAFBFD] dark:border-[#232836] dark:bg-[#151821]'
                  : 'border-[#D3CCF8] bg-[#F8F6FF] hover:bg-[#F2EEFE] dark:border-[#7661E2]/40 dark:bg-[#7661E2]/12'
              }`}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-xs dark:bg-[#1F2433]">
                {iconForType(n.type)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">{n.title}</p>
                  <span className="shrink-0 text-[10px] text-[#8B93A7] tabular-nums">{formatDateTime(n.createdAt, tz)}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#4B5565] dark:text-[#CBD5E1]">{n.message}</p>
                {n.taskCode && (
                  <span className="mt-1.5 inline-block font-mono text-[10px] font-semibold text-[#624CD4] dark:text-[#B7A9FA]">
                    Open {n.taskCode} →
                  </span>
                )}
              </div>
              {!n.read && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#624CD4]" aria-label="Unread" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

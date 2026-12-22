import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, AtSign, Bell, CheckCheck, CheckCircle2, ClipboardCheck, MessageSquare, RotateCcw, UserPlus } from 'lucide-react';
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
        return <AtSign className="h-4 w-4 text-[#624CD4]" />;
      case 'blocked':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case 'overdue':
      case 'deadline':
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
      default:
        return <MessageSquare className="h-4 w-4 text-[#8A909E]" />;
    }
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-6 px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#14151A] dark:text-[#EDEEF2]">
            Notifications
          </h2>
          <p className="mt-1 text-xs text-[#8A909E]">
            {unreadCount} unread update{unreadCount === 1 ? '' : 's'} for {currentUser.name}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={markAllNotificationsRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ECEEF2] bg-white px-3 py-1.5 text-xs font-medium text-[#14151A] hover:bg-[#F5F6F8] dark:border-[#1F222C] dark:bg-[#111216] dark:text-[#EDEEF2] dark:hover:bg-[#181A22] cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark all read
          </button>
        )}
      </div>

      {/* Underline tabs */}
      <div className="flex items-center gap-5 border-b border-[#ECEEF2] dark:border-[#1B1D24]">
        {[
          { id: 'all', label: 'All' },
          { id: 'unread', label: `Unread (${unreadCount})` },
        ].map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setFilter(t.id as typeof filter)}
              className={`relative pb-2.5 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'text-[#14151A] dark:text-[#EDEEF2]'
                  : 'text-[#8A909E] hover:text-[#14151A] dark:hover:text-[#EDEEF2]'
              }`}
            >
              {t.label}
              {active && <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#14151A] dark:bg-[#EDEEF2]" />}
            </button>
          );
        })}
      </div>

      {list.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="All caught up"
          description="Assignments, handovers, SLA escalations, mentions, and approvals will appear here."
        />
      ) : (
        <div className="divide-y divide-[#ECEEF2] overflow-hidden rounded-xl border border-[#ECEEF2] bg-white dark:divide-[#1B1D24] dark:border-[#1B1D24] dark:bg-[#111216]">
          {list.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                markNotificationRead(n.id);
                if (n.taskId) onOpenTask(n.taskId);
              }}
              className={`flex w-full items-start gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-[#FAFAFB] dark:hover:bg-[#15171E] cursor-pointer ${
                n.read ? '' : 'bg-[#FAF9FE] dark:bg-[#161522]'
              }`}
            >
              <span className="mt-0.5 shrink-0">{iconForType(n.type)}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-xs ${n.read ? 'font-medium text-[#4B5565] dark:text-[#CBD5E1]' : 'font-semibold text-[#14151A] dark:text-[#EDEEF2]'}`}>
                    {n.title}
                  </p>
                  <span className="shrink-0 text-[10px] text-[#8A909E] tabular-nums">{formatDateTime(n.createdAt, tz)}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#8E95A5]">{n.message}</p>
                {n.taskCode && (
                  <span className="mt-1 inline-block font-mono text-[10px] font-medium text-[#624CD4] dark:text-[#A99BFF]">
                    {n.taskCode} →
                  </span>
                )}
              </div>
              {!n.read && <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#624CD4]" aria-label="Unread" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

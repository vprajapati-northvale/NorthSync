import React from 'react';
import { CheckSquare, ClipboardCheck, LayoutDashboard, Menu, UserCircle2 } from 'lucide-react';
import { NavPage } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { filterAccessibleTasks } from '@/src/lib/utils';

interface MobileBottomNavProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  onOpenMobileMenu: () => void;
}

export function MobileBottomNav({ activePage, onNavigate, onOpenMobileMenu }: MobileBottomNavProps) {
  const { state, currentUser } = useStore();

  const accessibleTasks = filterAccessibleTasks(state.tasks, currentUser).filter((t) => !t.archived);
  const awaitingApprovals = accessibleTasks.filter(
    (t) =>
      (t.status === 'final_approval_pending' || t.status === 'under_review') &&
      (t.reviewerId === currentUser.id || (currentUser.permissions.canApproveFinal && t.status === 'final_approval_pending'))
  ).length;

  const items: Array<{
    id: NavPage | 'menu';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
    { id: 'my-workspace', label: 'My Work', icon: UserCircle2 },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'approvals', label: 'Approvals', icon: ClipboardCheck, badge: awaitingApprovals || undefined },
    { id: 'menu', label: 'Menu', icon: Menu },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#ECEEF2] bg-[#FAFAFB]/95 backdrop-blur-md lg:hidden dark:border-[#1B1D24] dark:bg-[#0C0D10]/95 pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-5 h-15">
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = item.id !== 'menu' && activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => (item.id === 'menu' ? onOpenMobileMenu() : onNavigate(item.id))}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'text-[#14151A] dark:text-[#EDEEF2]'
                  : 'text-[#8C92A3] hover:text-[#14151A] dark:text-[#6B7280] dark:hover:text-[#EDEEF2]'
              }`}
            >
              <span
                className={`relative flex h-7 w-9 items-center justify-center rounded-lg transition-colors ${
                  isActive ? 'text-[#624CD4] dark:text-[#A99BF8]' : ''
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {item.badge !== undefined && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#624CD4] px-1 text-[9px] font-bold text-white tabular-nums">
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

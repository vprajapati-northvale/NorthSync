import React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Folder,
  Info,
  Layers,
  SignalHigh,
  SignalLow,
  SignalMedium,
  X,
  AlertTriangle,
} from 'lucide-react';
import { Company, Employee, TaskPriority, TaskStatus } from '@/src/types/models';
import { PRIORITY_META, STATUS_META } from '@/src/lib/utils';
import { ToastMessage } from '@/src/context/StoreContext';

export function Avatar({
  employee,
  size = 'sm',
  ring = false,
}: {
  employee?: Employee;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ring?: boolean;
}) {
  const sizes = {
    xs: 'h-5 w-5 text-[10px]',
    sm: 'h-7 w-7 text-[11px]',
    md: 'h-9 w-9 text-xs',
    lg: 'h-12 w-12 text-sm',
  };

  if (!employee) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300 ${sizes[size]}`}
      >
        ?
      </span>
    );
  }

  return (
    <span
      title={`${employee.name} · ${employee.role}`}
      style={{ backgroundColor: employee.avatarBg, color: employee.avatarText }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${sizes[size]} ${
        ring ? 'ring-2 ring-white dark:ring-[#151821]' : ''
      }`}
    >
      {employee.initials}
    </span>
  );
}

export function AvatarStack({ employees, max = 4 }: { employees: Employee[]; max?: number }) {
  const visible = employees.slice(0, max);
  const extra = employees.length - visible.length;
  return (
    <div className="flex items-center -space-x-2">
      {visible.map((emp) => (
        <Avatar key={emp.id} employee={emp} size="sm" ring />
      ))}
      {extra > 0 && (
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#F1F2F6] text-[10px] font-semibold text-slate-600 ring-2 ring-white tabular-nums dark:bg-[#242938] dark:text-slate-300 dark:ring-[#151821]">
          +{extra}
        </span>
      )}
    </div>
  );
}

export function CompanyMark({ company, size = 'sm' }: { company?: Company; size?: 'xs' | 'sm' | 'md' }) {
  const color = company?.color || '#7661E2';
  const sizes = {
    xs: 'h-4 w-4 rounded-[4px]',
    sm: 'h-6 w-6 rounded-md',
    md: 'h-9 w-9 rounded-lg',
  };
  const iconSizes = {
    xs: 'h-2.5 w-2.5',
    sm: 'h-3.5 w-3.5',
    md: 'h-4.5 w-4.5',
  };

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${sizes[size]}`}
      style={{ backgroundColor: `${color}1A`, color }}
      aria-hidden="true"
    >
      {company?.id === 'comp-northsync-desk' || company?.shortCode === 'DESK' ? (
        <Layers className={iconSizes[size]} />
      ) : (
        <Folder className={iconSizes[size]} fill="currentColor" fillOpacity={0.85} />
      )}
    </span>
  );
}

export function StatusLabel({ status, compact = false }: { status: TaskStatus; compact?: boolean }) {
  const meta = STATUS_META[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
      style={{ color: meta.textColor }}
    >
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
        aria-hidden="true"
      />
      <span className="dark:hidden">{compact ? meta.shortLabel : meta.label}</span>
      <span className="hidden dark:inline" style={{ color: meta.darkText }}>
        {compact ? meta.shortLabel : meta.label}
      </span>
    </span>
  );
}

export function PrioritySignal({ priority, showLabel = true }: { priority: TaskPriority; showLabel?: boolean }) {
  const meta = PRIORITY_META[priority];
  const Icon = priority === 'low' ? SignalLow : priority === 'medium' ? SignalMedium : priority === 'high' ? SignalHigh : AlertCircle;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap" style={{ color: meta.color }}>
      <Icon className="h-3.5 w-3.5 shrink-0" />
      {showLabel && (
        <>
          <span className="dark:hidden">{meta.label}</span>
          <span className="hidden dark:inline" style={{ color: meta.darkText }}>
            {meta.label}
          </span>
        </>
      )}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#E4E6EC] bg-white/70 px-6 py-14 text-center dark:border-[#23252E] dark:bg-[#111216]/70">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-[#5B606E] dark:bg-[#1C1E26] dark:text-[#9CA3B5]">
        <Icon className="h-4.5 w-4.5" />
      </div>
      <h3 className="text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#6B7280] dark:text-[#8B92A5]">{description}</p>
      {actionLabel && onAction && (
        <button
          onClick={onAction}
          className="mt-4 rounded-lg bg-[#14151A] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function ToastContainer({ toasts, onDismiss }: { toasts: ToastMessage[]; onDismiss: (id: string) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed right-4 bottom-4 z-[80] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
      {toasts.map((t) => {
        const iconMap = {
          success: <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />,
          warning: <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />,
          error: <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />,
          info: <Info className="h-4 w-4 text-[#624CD4] dark:text-[#B7A9FA] shrink-0 mt-0.5" />,
        };
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[#E8EAF0] bg-white px-4 py-3 shadow-sm dark:border-[#23252E] dark:bg-[#14151B]"
          >
            {iconMap[t.variant]}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#14151A] dark:text-[#EDEEF2]">{t.title}</p>
              {t.description && <p className="mt-0.5 text-[11px] text-[#6B7280] dark:text-[#8B92A5]">{t.description}</p>}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

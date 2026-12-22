import React, { useMemo, useState } from 'react';
import { Check, Clock, ShieldCheck, Trash2, UserCheck, X } from 'lucide-react';
import { Department, Employee, UserRole } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import {
  DEPARTMENTS,
  formatDateTime,
  isManagerOrDirector,
  isScopedComplianceRole,
  ROLES,
  sortCompanies,
} from '@/src/lib/utils';
import { Avatar, CompanyMark } from '@/src/components/ui/Primitives';

interface DraftAssignment {
  role: UserRole;
  department: Department;
  companyId: string;
}

export function AccessManagementPanel({ showMatrix = true }: { showMatrix?: boolean }) {
  const { state, currentUser, approveMemberRequest, rejectMemberRequest, removeMember, updateEmployee } = useStore();
  const canManage = isManagerOrDirector(currentUser);
  const tz = state.settings.timezone;

  const activeCompanies = useMemo(
    () => sortCompanies(state.companies.filter((c) => !c.archived)),
    [state.companies]
  );

  const pendingMembers = useMemo(
    () => state.employees.filter((e) => e.accessStatus === 'pending'),
    [state.employees]
  );

  const approvedMembers = useMemo(
    () => state.employees.filter((e) => e.accessStatus !== 'pending' && e.accessStatus !== 'rejected'),
    [state.employees]
  );

  const caMembers = useMemo(
    () => approvedMembers.filter((e) => e.role === 'Chartered Accountant (CA)'),
    [approvedMembers]
  );

  const csMembers = useMemo(
    () => approvedMembers.filter((e) => e.role === 'Company Secretary (CS)'),
    [approvedMembers]
  );

  const [drafts, setDrafts] = useState<Record<string, DraftAssignment>>({});
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  if (!canManage) return null;

  const getDraft = (emp: Employee): DraftAssignment => {
    if (drafts[emp.id]) return drafts[emp.id];
    return {
      role: 'Operations Associate',
      department: 'Operations',
      companyId: activeCompanies[0]?.id || '',
    };
  };

  const setDraft = (empId: string, patch: Partial<DraftAssignment>, current: DraftAssignment) => {
    setDrafts((prev) => ({ ...prev, [empId]: { ...current, ...patch } }));
  };

  const assignComplianceOwner = (
    companyId: string,
    role: 'Chartered Accountant (CA)' | 'Company Secretary (CS)',
    newEmpId: string
  ) => {
    const candidates = role === 'Chartered Accountant (CA)' ? caMembers : csMembers;
    // Remove this company from any other member in the same compliance role if desired, or add to chosen
    candidates.forEach((emp) => {
      const hasCompany = emp.companyIds.includes(companyId);
      if (emp.id === newEmpId && !hasCompany) {
        updateEmployee(emp.id, {
          companyIds: [companyId],
          permissions: { ...emp.permissions, canViewAllCompanies: false },
        });
      } else if (emp.id !== newEmpId && hasCompany) {
        const nextIds = emp.companyIds.filter((id) => id !== companyId);
        updateEmployee(emp.id, {
          companyIds: nextIds,
          permissions: { ...emp.permissions, canViewAllCompanies: false },
        });
      }
    });
  };

  return (
    <div className="space-y-5">
      {/* Pending Access Lounge Queue */}
      {(pendingMembers.length > 0 || !showMatrix) && (
        <div className="overflow-hidden rounded-xl border border-[#ECEEF2] bg-white dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F2F6] px-5 py-3.5 dark:border-[#1B1D24]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4F2FE] text-[#624CD4] dark:bg-[#7661E2]/15 dark:text-[#B7A9FA]">
                <UserCheck className="h-3.5 w-3.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                  Access Lounge Requests
                </h3>
                <p className="text-[11px] text-[#8A909E]">
                  New Google sign-ins wait here until you approve them and assign their role.
                </p>
              </div>
            </div>
            <span className="rounded-md bg-[#F4F2FE] px-2 py-0.5 text-[11px] font-medium text-[#5B45D6] tabular-nums dark:bg-[#7661E2]/20 dark:text-[#CFC6FD]">
              {pendingMembers.length} waiting
            </span>
          </div>

          {pendingMembers.length === 0 ? (
            <div className="px-5 py-7 text-center text-xs text-[#8A909E]">
              No pending sign-in requests right now. New users will appear here automatically.
            </div>
          ) : (
            <div className="divide-y divide-[#F1F2F6] dark:divide-[#1B1D24]">
              {pendingMembers.map((emp) => {
                const draft = getDraft(emp);
                const scoped = isScopedComplianceRole(draft.role);
                return (
                  <div
                    key={emp.id}
                    className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <Avatar employee={emp} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">{emp.name}</p>
                          {emp.requestedAt && (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#8A909E] tabular-nums">
                              <Clock className="h-3 w-3" />
                              {formatDateTime(emp.requestedAt, tz)}
                            </span>
                          )}
                        </div>
                        {emp.email && <p className="text-[11px] text-[#6B7280] dark:text-[#8E95A8]">{emp.email}</p>}
                        {emp.requestNote && (
                          <p className="mt-1 text-xs italic text-[#4B5565] dark:text-[#CBD5E1]">
                            &ldquo;{emp.requestNote}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={draft.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          const nextDept: Department =
                            nextRole === 'Chartered Accountant (CA)'
                              ? 'Finance & Compliance'
                              : nextRole === 'Company Secretary (CS)'
                                ? 'Corporate Secretarial'
                                : nextRole === 'Director' || nextRole === 'Manager'
                                  ? 'Leadership'
                                  : draft.department;
                          setDraft(emp.id, { role: nextRole, department: nextDept }, draft);
                        }}
                        className="rounded-lg border border-[#E5E7EE] bg-[#FAFAFB] px-2.5 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#232630] dark:bg-[#0D0E12] dark:text-[#EDEEF2]"
                        aria-label={`Assign role for ${emp.name}`}
                      >
                        {ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>

                      <select
                        value={draft.department}
                        onChange={(e) => setDraft(emp.id, { department: e.target.value as Department }, draft)}
                        className="rounded-lg border border-[#E5E7EE] bg-[#FAFAFB] px-2.5 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#232630] dark:bg-[#0D0E12] dark:text-[#EDEEF2]"
                        aria-label={`Assign department for ${emp.name}`}
                      >
                        {DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      {scoped ? (
                        <select
                          value={draft.companyId}
                          onChange={(e) => setDraft(emp.id, { companyId: e.target.value }, draft)}
                          className="rounded-lg border border-[#7661E2]/40 bg-[#F4F2FE]/60 px-2.5 py-1.5 text-xs font-medium text-[#4F3BB8] focus:border-[#624CD4] focus:outline-none dark:border-[#7661E2]/40 dark:bg-[#7661E2]/15 dark:text-[#CFC6FD]"
                          aria-label={`Assign company for ${emp.name}`}
                        >
                          {activeCompanies.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} only
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                          All companies
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          approveMemberRequest(
                            emp.id,
                            draft.role,
                            draft.department,
                            scoped ? (draft.companyId ? [draft.companyId] : []) : activeCompanies.map((c) => c.id)
                          )
                        }
                        disabled={scoped && !draft.companyId}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#14151A] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 disabled:opacity-40 dark:bg-[#EDEEF2] dark:text-[#0C0D10] cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>

                      <button
                        type="button"
                        onClick={() => rejectMemberRequest(emp.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5E7EE] px-2.5 py-1.5 text-xs font-medium text-[#6B7280] hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700 dark:border-[#232630] dark:text-[#8E95A8] dark:hover:bg-amber-500/10 dark:hover:text-amber-300 cursor-pointer"
                        title="Decline access request"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>

                      {confirmRemoveId === emp.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={async () => {
                              await removeMember(emp.id);
                              setConfirmRemoveId(null);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer"
                          >
                            Confirm delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="rounded-lg border border-[#E5E7EE] px-2 py-1.5 text-xs font-medium text-[#6B7280] hover:bg-[#F3F4F6] dark:border-[#232630] dark:text-[#8E95A8] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(emp.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-[#E5E7EE] p-1.5 text-[#8A909E] hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-[#232630] dark:text-[#8E95A8] dark:hover:bg-red-500/10 dark:hover:text-red-300 cursor-pointer"
                          title="Remove profile and access permanently"
                          aria-label={`Remove ${emp.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Company CA & CS Assignment Matrix */}
      {showMatrix && (
        <div className="overflow-hidden rounded-xl border border-[#ECEEF2] bg-white dark:border-[#1B1D24] dark:bg-[#111216]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1F2F6] px-5 py-3.5 dark:border-[#1B1D24]">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F4F5F8] text-[#14151A] dark:bg-[#1A1D26] dark:text-[#EDEEF2]">
                <ShieldCheck className="h-3.5 w-3.5" />
              </span>
              <div>
                <h3 className="font-display text-sm font-semibold text-[#14151A] dark:text-[#EDEEF2]">
                  Company CA &amp; CS Assignments
                </h3>
                <p className="text-[11px] text-[#8A909E]">
                  CA and CS accounts can only access their assigned company. Team members, Managers, and Directors access all companies.
                </p>
              </div>
            </div>
          </div>

          <div className="custom-scrollbar overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#F1F2F6] bg-[#FAFAFB] text-[11px] font-medium text-[#8A909E] dark:border-[#1B1D24] dark:bg-[#0D0E12]">
                  <th className="py-2.5 pl-5 pr-3">Company</th>
                  <th className="py-2.5 px-3">Chartered Accountant (CA)</th>
                  <th className="py-2.5 pl-3 pr-5">Company Secretary (CS)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F2F6] dark:divide-[#1B1D24]">
                {activeCompanies.map((company) => {
                  const assignedCa = caMembers.find((e) => e.companyIds.includes(company.id));
                  const assignedCs = csMembers.find((e) => e.companyIds.includes(company.id));
                  return (
                    <tr key={company.id}>
                      <td className="py-3 pl-5 pr-3">
                        <div className="flex items-center gap-2.5">
                          <CompanyMark company={company} size="sm" />
                          <div>
                            <p className="text-xs font-semibold text-[#14151A] dark:text-[#EDEEF2]">{company.name}</p>
                            <p className="font-mono text-[10px] text-[#8A909E]">{company.shortCode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={assignedCa?.id || ''}
                          onChange={(e) => assignComplianceOwner(company.id, 'Chartered Accountant (CA)', e.target.value)}
                          className="w-full max-w-[230px] rounded-lg border border-[#E5E7EE] bg-[#FAFAFB] px-2.5 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#232630] dark:bg-[#0D0E12] dark:text-[#EDEEF2]"
                        >
                          <option value="">Unassigned</option>
                          {caMembers.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pl-3 pr-5">
                        <select
                          value={assignedCs?.id || ''}
                          onChange={(e) => assignComplianceOwner(company.id, 'Company Secretary (CS)', e.target.value)}
                          className="w-full max-w-[230px] rounded-lg border border-[#E5E7EE] bg-[#FAFAFB] px-2.5 py-1.5 text-xs text-[#14151A] focus:border-[#624CD4] focus:outline-none dark:border-[#232630] dark:bg-[#0D0E12] dark:text-[#EDEEF2]"
                        >
                          <option value="">Unassigned</option>
                          {csMembers.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.name}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

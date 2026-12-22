import React, { useState } from 'react';
import { Bookmark, ChevronDown, ChevronUp, Plus, Trash2, X } from 'lucide-react';
import { Department, SocialMediaFields, TaskPriority, TaskStatus, TaskTemplate } from '@/src/types/models';
import { useStore } from '@/src/context/StoreContext';
import { canAccessCompany, DEPARTMENTS, getTodayDateKey, offsetDateKey, sortCompanies, STATUS_META, STATUS_ORDER } from '@/src/lib/utils';

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  presetCompanyId?: string;
  presetStatus?: TaskStatus;
}

export function CreateTaskModal({ open, onClose, presetCompanyId, presetStatus }: CreateTaskModalProps) {
  const { state, currentUser, createTask, addCategory, deleteTaskTemplate } = useStore();
  const today = getTodayDateKey(state.settings.timezone);
  const activeCompanies = sortCompanies(
    state.companies.filter((c) => !c.archived && canAccessCompany(currentUser, c.id))
  );

  const isContentPreset = presetStatus === 'content_writing';
  const defaultWriter = state.employees.find(
    (e) => e.role === 'Content Writer' && e.accessStatus !== 'pending' && e.accessStatus !== 'rejected'
  );
  const [title, setTitle] = useState('');
  const [companyId, setCompanyId] = useState(presetCompanyId || activeCompanies[0]?.id || '');
  const [department, setDepartment] = useState<Department>(
    isContentPreset ? 'Content & Editorial' : currentUser.department
  );
  const [category, setCategory] = useState(
    isContentPreset
      ? state.categories.find((c) => c === 'Content') || state.categories[0] || 'Content'
      : state.categories[0] || 'General Tasks'
  );
  const [briefing, setBriefing] = useState('');
  const [assignedToId, setAssignedToId] = useState(
    isContentPreset && defaultWriter ? defaultWriter.id : currentUser.id
  );
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [deadline, setDeadline] = useState(offsetDateKey(2, today));
  const [status, setStatus] = useState<TaskStatus>(presetStatus || 'pending');

  // Optional details
  const [showOptional, setShowOptional] = useState(isContentPreset);
  const [requestedById, setRequestedById] = useState(currentUser.id);
  const [reviewerId, setReviewerId] = useState(state.employees.find((e) => e.role === 'Director')?.id || '');
  const [nextAssigneeId, setNextAssigneeId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [estimatedHours, setEstimatedHours] = useState('3');
  const [workflowTemplateId, setWorkflowTemplateId] = useState('');
  const [requiresFinalApproval, setRequiresFinalApproval] = useState(false);

  // Inline custom category
  const [addingCat, setAddingCat] = useState(false);
  const [customCat, setCustomCat] = useState('');

  // Subtasks
  const [subtasks, setSubtasks] = useState<Array<{ title: string; assigneeId: string; deadline: string }>>([]);
  const [newSubTitle, setNewSubTitle] = useState('');

  // Social media optional fields
  const [socialPlatform, setSocialPlatform] = useState<SocialMediaFields['platform']>('Instagram');
  const [socialFormat, setSocialFormat] = useState<SocialMediaFields['contentFormat']>('Carousel');
  const [socialCaption, setSocialCaption] = useState('');
  const [socialScript, setSocialScript] = useState('');
  const [socialSchedule, setSocialSchedule] = useState('');

  if (!open) return null;

  const isSocialOrVideo = category === 'Social Media' || category === 'Video' || category === 'Content';

  const handleCreateCustomCat = () => {
    if (!customCat.trim()) return;
    addCategory(customCat.trim());
    setCategory(customCat.trim());
    setCustomCat('');
    setAddingCat(false);
  };

  const handleAddSubtask = () => {
    if (!newSubTitle.trim()) return;
    setSubtasks((prev) => [...prev, { title: newSubTitle.trim(), assigneeId: assignedToId, deadline }]);
    setNewSubTitle('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    createTask({
      title,
      companyId: presetCompanyId || companyId || activeCompanies[0]?.id,
      department,
      category,
      briefing,
      requestedById,
      assignedToId,
      reviewerId: reviewerId || undefined,
      nextAssigneeId: nextAssigneeId || undefined,
      priority,
      startDate,
      deadline,
      estimatedHours: Number(estimatedHours) || 2,
      status,
      workflowTemplateId: workflowTemplateId || undefined,
      requiresFinalApproval,
      subtasks,
      socialMedia: isSocialOrVideo
        ? {
            platform: socialPlatform,
            contentFormat: socialFormat,
            caption: socialCaption || undefined,
            script: socialScript || undefined,
            scheduledPublishDate: socialSchedule || undefined,
          }
        : undefined,
    });
    setTitle('');
    setBriefing('');
    setSubtasks([]);
    setShowOptional(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#ECEEF2] bg-white shadow-2xl dark:border-[#1B1D24] dark:bg-[#111216]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#ECEEF2] px-5 py-4 dark:border-[#1B1D24]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14151A] dark:text-[#EDEEF2]">Create new task</h2>
            <p className="text-[11px] text-[#7B8396]">
              Creator ({currentUser.name}) and exact timestamp are logged automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="custom-scrollbar flex-1 space-y-4 overflow-y-auto p-5">
          {/* Quick Start from Task Template */}
          {state.taskTemplates.length > 0 && (
            <div className="rounded-xl border border-[#ECEAF6] bg-[#FAFBFD] p-3 space-y-2 dark:border-[#252A38] dark:bg-[#181B25]">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#647087] dark:text-[#9AA3B5]">
                <Bookmark className="h-3.5 w-3.5 text-[#624CD4]" />
                Start from template
              </p>
              <div className="flex flex-wrap gap-1.5">
                {state.taskTemplates.map((tpl: TaskTemplate) => (
                  <div key={tpl.id} className="inline-flex items-center rounded-lg border border-[#E2E4ED] bg-white dark:border-[#2A3042] dark:bg-[#1C202D]">
                    <button
                      type="button"
                      onClick={() => {
                        setTitle(tpl.title);
                        if (tpl.companyId && !presetCompanyId) setCompanyId(tpl.companyId);
                        setDepartment(tpl.department);
                        setCategory(tpl.category);
                        setBriefing(tpl.briefing);
                        setPriority(tpl.priority);
                        setEstimatedHours(String(tpl.estimatedHours));
                        setWorkflowTemplateId(tpl.workflowTemplateId || '');
                        setRequiresFinalApproval(tpl.requiresFinalApproval);
                        setSubtasks(tpl.subtasks.map((s) => ({ title: s.title, assigneeId: assignedToId, deadline })));
                        setShowOptional(true);
                      }}
                      className="px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:text-[#624CD4] dark:text-[#CBD5E1] cursor-pointer"
                    >
                      {tpl.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTaskTemplate(tpl.id)}
                      className="pr-2 pl-1 py-1 text-[#9AA2B5] hover:text-red-500 cursor-pointer"
                      title="Delete template"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[#334155] dark:text-[#CBD5E1]">Task title *</span>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Update Northvale Investor Relations PDF"
              className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-sm text-[#171923] placeholder:text-[#9AA2B5] focus:border-[#7661E2] focus:bg-white focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Company</span>
              <select
                value={companyId}
                onChange={(e) => setCompanyId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                {activeCompanies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Department</span>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as Department)}
                className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Category</span>
                <button
                  type="button"
                  onClick={() => setAddingCat((v) => !v)}
                  className="text-[11px] font-medium text-[#624CD4] hover:underline cursor-pointer"
                >
                  + Custom
                </button>
              </div>
              {addingCat ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customCat}
                    onChange={(e) => setCustomCat(e.target.value)}
                    placeholder="Category name"
                    className="flex-1 rounded-lg border border-[#7661E2] bg-white px-2.5 py-1.5 text-xs focus:outline-none dark:bg-[#1B1F2C]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCustomCat}
                    className="rounded-lg bg-[#624CD4] px-2.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
                >
                  {state.categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Assign to (any role)</span>
              <select
                value={assignedToId}
                onChange={(e) => setAssignedToId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                {state.employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.role})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Priority</span>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Deadline</span>
              <input
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs focus:border-[#7661E2] focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[#4B5565] dark:text-[#CBD5E1]">Briefing / Instructions</span>
            <textarea
              rows={3}
              value={briefing}
              onChange={(e) => setBriefing(e.target.value)}
              placeholder="Explain what needs to be done, key references, and acceptance expectations..."
              className="w-full rounded-lg border border-[#E2E4ED] bg-[#FAFBFD] px-3 py-2 text-xs leading-relaxed focus:border-[#7661E2] focus:bg-white focus:outline-none dark:border-[#2A3042] dark:bg-[#1B1F2C] dark:text-[#EEF0F4]"
            />
          </label>

          {/* Expandable Optional Details */}
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl border border-[#ECEEF4] bg-[#FAFBFD] px-4 py-2.5 text-xs font-semibold text-[#334155] hover:bg-[#F3F4F8] dark:border-[#262B3A] dark:bg-[#191D28] dark:text-[#CBD5E1] cursor-pointer"
          >
            <span>Optional details (workflow, approver, subtasks, social fields)</span>
            {showOptional ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showOptional && (
            <div className="space-y-4 rounded-xl border border-[#ECEEF4] bg-[#FAFBFD]/70 p-4 dark:border-[#242938] dark:bg-[#181B25]">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#647087]">Workflow Template</span>
                  <select
                    value={workflowTemplateId}
                    onChange={(e) => setWorkflowTemplateId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">None (flexible direct task)</option>
                    {state.workflowTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#647087]">Initial Status</span>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#647087]">Requested By</span>
                  <select
                    value={requestedById}
                    onChange={(e) => setRequestedById(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    {state.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#647087]">Reviewer / Approver</span>
                  <select
                    value={reviewerId}
                    onChange={(e) => setReviewerId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">No reviewer assigned</option>
                    {state.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.role})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#647087]">Next Assignee (optional)</span>
                  <select
                    value={nextAssigneeId}
                    onChange={(e) => setNextAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  >
                    <option value="">Select later</option>
                    {state.employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#647087]">Start Date</span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-medium text-[#647087]">Est. Hours</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={estimatedHours}
                      onChange={(e) => setEstimatedHours(e.target.value)}
                      className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#334155] cursor-pointer dark:text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={requiresFinalApproval}
                  onChange={(e) => setRequiresFinalApproval(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#624CD4]"
                />
                <span>Require mandatory final approval before marking task as Completed</span>
              </label>

              {/* Subtasks builder */}
              <div className="space-y-2 border-t border-[#E6E7EF] pt-3 dark:border-[#252A38]">
                <p className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">Subtasks / checklist</p>
                {subtasks.map((st, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs dark:bg-[#1E2230]">
                    <span className="truncate">{st.title}</span>
                    <button
                      type="button"
                      onClick={() => setSubtasks((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-slate-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubTitle}
                    onChange={(e) => setNewSubTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Add a subtask step and press Enter..."
                    className="flex-1 rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#F5F6FA] dark:border-[#2A3042] dark:bg-[#1C202D] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </div>
              </div>

              {/* Social media / content writing fields */}
              {isSocialOrVideo && (
                <div className="space-y-3 border-t border-[#E6E7EF] pt-3 dark:border-[#252A38]">
                  <p className="text-xs font-semibold text-[#171923] dark:text-[#EEF0F4]">Content writing / social media fields</p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <select
                      value={socialPlatform}
                      onChange={(e) => setSocialPlatform(e.target.value as SocialMediaFields['platform'])}
                      className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    >
                      <option value="Instagram">Instagram</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="YouTube">YouTube</option>
                      <option value="X (Twitter)">X (Twitter)</option>
                      <option value="Facebook">Facebook</option>
                      <option value="Multi-Platform">Multi-Platform</option>
                    </select>
                    <select
                      value={socialFormat}
                      onChange={(e) => setSocialFormat(e.target.value as SocialMediaFields['contentFormat'])}
                      className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                    >
                      <option value="Carousel">Carousel</option>
                      <option value="Static Post">Static Post</option>
                      <option value="Reel / Short">Reel / Short</option>
                      <option value="Video">Video</option>
                      <option value="Story">Story</option>
                      <option value="Article">Article</option>
                    </select>
                    <input
                      type="date"
                      value={socialSchedule}
                      onChange={(e) => setSocialSchedule(e.target.value)}
                      className="rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                      title="Scheduled publishing date"
                    />
                  </div>
                  <input
                    type="text"
                    value={socialCaption}
                    onChange={(e) => setSocialCaption(e.target.value)}
                    placeholder="Caption draft (optional)"
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                  <input
                    type="text"
                    value={socialScript}
                    onChange={(e) => setSocialScript(e.target.value)}
                    placeholder="Script / creative hook (optional)"
                    className="w-full rounded-lg border border-[#E2E4ED] bg-white px-2.5 py-1.5 text-xs dark:border-[#2A3042] dark:bg-[#1C202D]"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[#ECEEF2] bg-[#FAFAFB] px-5 py-3.5 dark:border-[#1B1D24] dark:bg-[#0C0D10]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-xs font-medium text-[#6B7280] hover:bg-[#ECEEF2] dark:hover:bg-[#1B1D24] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#14151A] px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#23252E] dark:bg-[#EDEEF2] dark:text-[#111216] dark:hover:bg-white cursor-pointer"
          >
            Create task
          </button>
        </div>
      </form>
    </div>
  );
}

import { Company, Task } from '@/src/types/models';
import { offsetDateKey, STATUS_META } from '@/src/lib/utils';

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export class CalendarAuthError extends Error {
  constructor(message = 'Your Google Calendar session has expired. Please reconnect.') {
    super(message);
    this.name = 'CalendarAuthError';
  }
}

export interface CalendarSyncResult {
  created: number;
  updated: number;
  failed: Array<{ taskCode: string; title: string; error: string }>;
}

interface GoogleCalendarEventBody {
  summary: string;
  description: string;
  start: { date?: string; dateTime?: string; timeZone?: string };
  end: { date?: string; dateTime?: string; timeZone?: string };
  extendedProperties: {
    private: {
      northSyncTaskId: string;
      northSyncTaskCode: string;
    };
  };
}

function toTimedIsoRange(dateKey: string, startHour: number, durationHours: number): { startIso: string; endIso: string } {
  const clampedStart = Math.max(0, Math.min(23, Math.floor(startHour)));
  const clampedDur = Math.max(1, Math.min(12, Math.round(durationHours || 1)));
  const pad = (n: number) => String(n).padStart(2, '0');
  const startIso = `${dateKey}T${pad(clampedStart)}:00:00`;
  const endHour = clampedStart + clampedDur;
  if (endHour <= 23) {
    return { startIso, endIso: `${dateKey}T${pad(endHour)}:00:00` };
  }
  const nextDate = offsetDateKey(1, dateKey);
  return { startIso, endIso: `${nextDate}T${pad(endHour - 24)}:00:00` };
}

function buildEventPayload(task: Task, company: Company | undefined, timezone: string): GoogleCalendarEventBody {
  const companyLabel = company?.name || task.companyId;
  const statusLabel = STATUS_META[task.status]?.label || task.status;
  const lines = [
    `Company: ${companyLabel}`,
    `Task Code: ${task.code}`,
    `Department: ${task.department}`,
    `Category: ${task.category}`,
    `Status: ${statusLabel}`,
    `Priority: ${task.priority.toUpperCase()}`,
    `Deadline: ${task.deadline}`,
  ];
  if (task.briefing?.trim()) {
    lines.push('', task.briefing.trim().slice(0, 600));
  }
  lines.push('', 'Synced from NorthSync — Master Tracker');

  const baseDate = task.deadline || task.startDate;
  const isTimed = typeof task.scheduledHour === 'number' && !Number.isNaN(task.scheduledHour);
  const summaryPrefix = task.status === 'completed' ? '✓ ' : '';
  const summary = `${summaryPrefix}[${task.code}] ${task.title}`;

  if (isTimed && baseDate) {
    const { startIso, endIso } = toTimedIsoRange(baseDate, task.scheduledHour as number, task.durationHours || 1);
    return {
      summary,
      description: lines.join('\n'),
      start: { dateTime: startIso, timeZone: timezone },
      end: { dateTime: endIso, timeZone: timezone },
      extendedProperties: {
        private: {
          northSyncTaskId: task.id,
          northSyncTaskCode: task.code,
        },
      },
    };
  }

  const endExclusive = offsetDateKey(1, baseDate);
  return {
    summary,
    description: lines.join('\n'),
    start: { date: baseDate },
    end: { date: endExclusive },
    extendedProperties: {
      private: {
        northSyncTaskId: task.id,
        northSyncTaskCode: task.code,
      },
    },
  };
}

async function findExistingEventId(token: string, taskId: string): Promise<string | null> {
  const params = new URLSearchParams({
    privateExtendedProperty: `northSyncTaskId=${taskId}`,
    maxResults: '1',
    singleEvents: 'false',
  });
  const res = await fetch(`${CALENDAR_API_BASE}?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (res.status === 401) {
    throw new CalendarAuthError();
  }
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as { items?: Array<{ id?: string; status?: string }> };
  const match = data.items?.find((item) => item.id && item.status !== 'cancelled');
  return match?.id || null;
}

export async function syncTasksToGoogleCalendar(
  token: string,
  tasks: Task[],
  companies: Company[],
  timezone: string,
  onProgress?: (completed: number, total: number) => void
): Promise<CalendarSyncResult> {
  const companyMap = new Map(companies.map((c) => [c.id, c]));
  const eligible = tasks.filter((t) => Boolean(t.deadline || t.startDate));
  const result: CalendarSyncResult = { created: 0, updated: 0, failed: [] };

  for (let i = 0; i < eligible.length; i += 1) {
    const task = eligible[i];
    const company = companyMap.get(task.companyId);
    const body = buildEventPayload(task, company, timezone || 'Asia/Kolkata');

    try {
      const existingId = await findExistingEventId(token, task.id);
      const url = existingId ? `${CALENDAR_API_BASE}/${encodeURIComponent(existingId)}` : CALENDAR_API_BASE;
      const method = existingId ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        throw new CalendarAuthError();
      }
      if (!res.ok) {
        let msg = `Calendar API error (${res.status})`;
        try {
          const errBody = (await res.json()) as { error?: { message?: string } };
          if (errBody?.error?.message) msg = errBody.error.message;
        } catch {
          // keep fallback message
        }
        result.failed.push({ taskCode: task.code, title: task.title, error: msg });
      } else if (existingId) {
        result.updated += 1;
      } else {
        result.created += 1;
      }
    } catch (err) {
      if (err instanceof CalendarAuthError) {
        throw err;
      }
      result.failed.push({
        taskCode: task.code,
        title: task.title,
        error: err instanceof Error ? err.message : 'Network error while syncing',
      });
    }

    onProgress?.(i + 1, eligible.length);
  }

  return result;
}

export async function upsertTaskToGoogleCalendar(
  token: string,
  task: Task,
  companies: Company[],
  timezone: string
): Promise<'created' | 'updated' | 'skipped'> {
  if (!task.deadline && !task.startDate) return 'skipped';
  const company = companies.find((c) => c.id === task.companyId);
  const body = buildEventPayload(task, company, timezone || 'Asia/Kolkata');
  const existingId = await findExistingEventId(token, task.id);
  const url = existingId ? `${CALENDAR_API_BASE}/${encodeURIComponent(existingId)}` : CALENDAR_API_BASE;
  const method = existingId ? 'PATCH' : 'POST';

  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (res.status === 401) {
    throw new CalendarAuthError();
  }
  if (!res.ok) {
    let msg = `Calendar API error (${res.status})`;
    try {
      const errBody = (await res.json()) as { error?: { message?: string } };
      if (errBody?.error?.message) msg = errBody.error.message;
    } catch {
      // keep fallback message
    }
    throw new Error(msg);
  }
  return existingId ? 'updated' : 'created';
}

export async function deleteTaskFromGoogleCalendar(
  token: string,
  taskId: string
): Promise<boolean> {
  const existingId = await findExistingEventId(token, taskId);
  if (!existingId) return false;
  const res = await fetch(`${CALENDAR_API_BASE}/${encodeURIComponent(existingId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (res.status === 401) {
    throw new CalendarAuthError();
  }
  return res.ok || res.status === 404;
}

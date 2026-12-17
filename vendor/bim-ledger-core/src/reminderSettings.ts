export interface ReminderSettings {
  enabled: boolean;
  daysBeforeDue: number[];
  overdueFollowUpDays: number[];
  reminderHour: number;
  emailDigestEnabled: boolean;
}

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  enabled: true,
  daysBeforeDue: [3, 0],
  overdueFollowUpDays: [1, 3],
  reminderHour: 9,
  emailDigestEnabled: false,
};

function sanitizeDayOffsets(
  raw: unknown,
  minDay: number,
  maxDay: number,
  fallback: number[],
  sortOrder: 'asc' | 'desc',
): number[] {
  if (!Array.isArray(raw)) {
    return [...fallback];
  }
  const unique = new Set<number>();
  for (const entry of raw) {
    const parsed = Number(entry);
    if (!Number.isFinite(parsed)) continue;
    const rounded = Math.round(parsed);
    if (rounded >= minDay && rounded <= maxDay) {
      unique.add(rounded);
    }
    if (unique.size >= 10) break;
  }
  const sorted = Array.from(unique).sort((a, b) =>
    sortOrder === 'desc' ? b - a : a - b,
  );
  return sorted;
}

export function normalizeReminderSettings(raw?: unknown): ReminderSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: DEFAULT_REMINDER_SETTINGS.enabled,
      daysBeforeDue: [...DEFAULT_REMINDER_SETTINGS.daysBeforeDue],
      overdueFollowUpDays: [...DEFAULT_REMINDER_SETTINGS.overdueFollowUpDays],
      reminderHour: DEFAULT_REMINDER_SETTINGS.reminderHour,
      emailDigestEnabled: DEFAULT_REMINDER_SETTINGS.emailDigestEnabled,
    };
  }
  const obj = raw as Record<string, unknown>;
  const enabled =
    obj.enabled === undefined || obj.enabled === null
      ? DEFAULT_REMINDER_SETTINGS.enabled
      : Boolean(obj.enabled);
  const daysBeforeDue = sanitizeDayOffsets(
    obj.daysBeforeDue,
    0,
    30,
    DEFAULT_REMINDER_SETTINGS.daysBeforeDue,
    'desc',
  );
  const overdueFollowUpDays = sanitizeDayOffsets(
    obj.overdueFollowUpDays,
    1,
    30,
    DEFAULT_REMINDER_SETTINGS.overdueFollowUpDays,
    'asc',
  );
  const parsedHour = Number(obj.reminderHour);
  const reminderHour =
    obj.reminderHour !== undefined &&
    obj.reminderHour !== null &&
    Number.isFinite(parsedHour)
      ? Math.max(0, Math.min(23, Math.round(parsedHour)))
      : DEFAULT_REMINDER_SETTINGS.reminderHour;
  const emailDigestEnabled =
    obj.emailDigestEnabled === undefined || obj.emailDigestEnabled === null
      ? DEFAULT_REMINDER_SETTINGS.emailDigestEnabled
      : Boolean(obj.emailDigestEnabled);

  return {
    enabled,
    daysBeforeDue,
    overdueFollowUpDays,
    reminderHour,
    emailDigestEnabled,
  };
}

export function getReminderSettingsSignature(raw?: unknown): string {
  const norm = normalizeReminderSettings(raw);
  return [
    norm.enabled ? '1' : '0',
    norm.daysBeforeDue.join(','),
    norm.overdueFollowUpDays.join(','),
    String(norm.reminderHour),
    norm.emailDigestEnabled ? '1' : '0',
  ].join('|');
}

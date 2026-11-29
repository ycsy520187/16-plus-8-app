import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import { formatTemplate, getTranslation } from '@/src/i18n';
import type { DailyRecord, SupportedLanguage, TimeFormat, WeeklyPlan } from '@/src/types';
import {
  addDays,
  buildWindowBounds,
  EATING_WINDOW_MINUTES,
  formatMinutes,
  getCycleDateKeys,
  getPlanCycleDays,
  parseDateKey,
} from '@/src/utils/time';

export async function getCalendarPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await Calendar.getCalendarPermissions();
    return res.granted;
  } catch {
    return false;
  }
}

export async function requestCalendarPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await Calendar.requestCalendarPermissions();
    return res.granted;
  } catch {
    return false;
  }
}

/** 查找或创建 App 专属系统日历，返回可写入的 ExpoCalendar 实例 */
async function resolveWritableCalendar(
  preferredCalendarId?: string
): Promise<Calendar.ExpoCalendar | null> {
  if (Platform.OS === 'web') return null;

  const granted = await requestCalendarPermission();
  if (!granted) return null;

  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);

  if (preferredCalendarId) {
    const existing = calendars.find((c) => c.id === preferredCalendarId && c.allowsModifications);
    if (existing) return existing;
  }

  const dedicated = calendars.find((c) => c.title === '16+8' && c.allowsModifications);
  if (dedicated) return dedicated;

  // 尝试创建专属系统日历
  try {
    if (Platform.OS === 'ios') {
      const defaultCal = Calendar.getDefaultCalendarSync();
      const created = await Calendar.createCalendar({
        title: '16+8',
        color: '#000000',
        entityType: Calendar.EntityTypes.EVENT,
        sourceId: defaultCal?.source?.id,
        source: defaultCal?.source,
        name: 'sixteenPlusEight',
        ownerAccount: 'personal',
        accessLevel: Calendar.CalendarAccessLevel.OWNER,
      });
      return created;
    } else {
      const primary =
        calendars.find((c) => c.isPrimary && c.allowsModifications) ??
        calendars.find((c) => c.allowsModifications);
      if (primary) return primary;
    }
  } catch {
    // 某些厂商 Android 禁止创建本地日历，优雅回退到主日历
  }

  return (
    calendars.find((c) => c.isPrimary && c.allowsModifications) ??
    calendars.find((c) => c.allowsModifications) ??
    null
  );
}

/** 构造系统日历事件的开始与结束提醒（iOS 支持开始 0 分与结束 +480 分双提醒，Android 使用 0 分开始提醒） */
function buildWindowCalendarAlarms(): { relativeOffset: number }[] {
  if (Platform.OS === 'ios') {
    return [{ relativeOffset: 0 }, { relativeOffset: EATING_WINDOW_MINUTES }];
  }
  return [{ relativeOffset: 0 }];
}

async function upsertCalendarEvent(
  calendar: Calendar.ExpoCalendar,
  existingEventId: string | undefined,
  payload: {
    title: string;
    startDate: Date;
    endDate: Date;
    notes: string;
    alarms: { relativeOffset: number }[];
  }
): Promise<string> {
  if (existingEventId) {
    try {
      const existing = await Calendar.ExpoCalendarEvent.get(existingEventId);
      await existing.update(payload);
      return existing.id;
    } catch {
      // 旧事件可能已被用户手动删除，重新创建
    }
  }
  const created = await calendar.createEvent(payload);
  return created.id;
}

export interface WeeklyCalendarSyncResult {
  synced: boolean;
  calendarId?: string;
  eventIds: Record<string, string>;
  renewalEventId?: string;
}

/**
 * 将用户自定义的整周 7 天 16+8 周期一次性同步到手机原生系统日历（iOS / Android 通用）：
 * 1. 为本周期第 1~7 天全部写入/更新 8 小时进食窗口日程（按事件 ID 去重，不重复创建）；
 * 2. 在周期结束次日（第 8 天 09:00）写入/更新一条“本周 16+8 到期，提醒主人重新开启”的系统日历提醒。
 */
export async function syncWeeklyPlanToSystemCalendar(
  plan: WeeklyPlan,
  dailyRecords: Record<string, DailyRecord>,
  language: SupportedLanguage,
  timeFormat: TimeFormat = '24h',
  preferredCalendarId?: string
): Promise<WeeklyCalendarSyncResult> {
  if (Platform.OS === 'web') {
    return { synced: false, eventIds: {} };
  }

  try {
    const calendar = await resolveWritableCalendar(preferredCalendarId);
    if (!calendar) {
      return { synced: false, eventIds: {} };
    }

    const t = getTranslation(language);
    const dateKeys = getCycleDateKeys(plan.weekStartDate, getPlanCycleDays(plan));
    const totalDays = dateKeys.length;
    const rangeText = `${formatMinutes(plan.startMinutes, timeFormat)} - ${formatMinutes(
      plan.endMinutes,
      timeFormat
    )}`;
    const alarms = buildWindowCalendarAlarms();
    const updatedEventIds: Record<string, string> = { ...(plan.systemCalendarEventIds ?? {}) };

    for (let i = 0; i < dateKeys.length; i++) {
      const dateKey = dateKeys[i];
      const rec = dailyRecords[dateKey];
      const { start, end } = buildWindowBounds(dateKey, plan.startMinutes);
      const dayLabel = formatTemplate(t.weekly.cycleDayProgress, { day: i + 1, total: totalDays });
      const statusLabel = rec?.completed ? t.calendar.statusCompleted : dayLabel;
      const title = `${t.appName} · ${statusLabel} (${rangeText})`;
      const notesLines = [
        `${t.calendar.windowRange}: ${rangeText}`,
        `${t.weekly.currentWeekTag}: ${plan.weekStartDate} ~ ${plan.weekEndDate} (${dayLabel})`,
      ];
      if (rec) {
        notesLines.push(`${t.calendar.waterLabel}: ${rec.waterCups} ${t.common.cupsUnit}`);
        notesLines.push(`${t.calendar.mealsLabel}: ${rec.meals.length}`);
      }

      const existingId = updatedEventIds[dateKey] ?? rec?.systemCalendarEventId;
      const savedId = await upsertCalendarEvent(calendar, existingId, {
        title,
        startDate: start,
        endDate: end,
        notes: notesLines.join('\n'),
        alarms,
      });
      updatedEventIds[dateKey] = savedId;
    }

    // 第 8 天 09:00 写入到期重新设置提醒
    const renewalDay = addDays(parseDateKey(plan.weekEndDate), 1);
    const renewalStart = new Date(
      renewalDay.getFullYear(),
      renewalDay.getMonth(),
      renewalDay.getDate(),
      9,
      0,
      0,
      0
    );
    const renewalEnd = new Date(renewalStart.getTime() + 30 * 60 * 1000);
    const renewalNotes = formatTemplate(t.notifications.cycleRenewalBody, {
      startDate: plan.weekStartDate,
      endDate: plan.weekEndDate,
    });

    const renewalEventId = await upsertCalendarEvent(calendar, plan.systemCalendarRenewalEventId, {
      title: t.notifications.cycleRenewalTitle,
      startDate: renewalStart,
      endDate: renewalEnd,
      notes: renewalNotes,
      alarms: [{ relativeOffset: 0 }],
    });

    return {
      synced: true,
      calendarId: calendar.id,
      eventIds: updatedEventIds,
      renewalEventId,
    };
  } catch {
    return { synced: false, eventIds: {} };
  }
}

/**
 * 更新某一天的 16+8 打卡结果到系统日历（若该日已由整周同步创建事件，则原地更新状态与备注）。
 */
export async function syncDailyRecordToSystemCalendar(
  record: DailyRecord,
  language: SupportedLanguage,
  preferredCalendarId?: string,
  timeFormat: TimeFormat = '24h',
  existingEventId?: string
): Promise<{ calendarId?: string; eventId?: string; synced: boolean }> {
  if (Platform.OS === 'web') {
    return { synced: false };
  }

  try {
    const calendar = await resolveWritableCalendar(preferredCalendarId);
    if (!calendar) return { synced: false };

    const t = getTranslation(language);
    const { start, end } = buildWindowBounds(record.date, record.plannedStartMinutes);
    const statusLabel = record.completed ? t.calendar.statusCompleted : t.calendar.statusIncomplete;
    const rangeText = `${formatMinutes(record.plannedStartMinutes, timeFormat)} - ${formatMinutes(
      record.plannedEndMinutes,
      timeFormat
    )}`;
    const title = `${t.appName} · ${statusLabel} (${rangeText})`;
    const notes = [
      `${t.calendar.windowRange}: ${rangeText}`,
      `${t.calendar.waterLabel}: ${record.waterCups} ${t.common.cupsUnit}`,
      `${t.calendar.mealsLabel}: ${record.meals.length}`,
    ].join('\n');

    const savedId = await upsertCalendarEvent(
      calendar,
      existingEventId ?? record.systemCalendarEventId,
      {
        title,
        startDate: start,
        endDate: end,
        notes,
        alarms: buildWindowCalendarAlarms(),
      }
    );

    return {
      calendarId: calendar.id,
      eventId: savedId,
      synced: true,
    };
  } catch {
    return { synced: false };
  }
}

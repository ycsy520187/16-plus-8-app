import { Platform } from 'react-native';
import * as Calendar from 'expo-calendar';
import { getTranslation } from '@/src/i18n';
import type { DailyRecord, SupportedLanguage } from '@/src/types';
import { buildWindowBounds, formatMinutes } from '@/src/utils/time';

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
      const primary = calendars.find((c) => c.isPrimary && c.allowsModifications) ??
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

/**
 * 将某一天的 16+8 进食窗口与打卡记录写入手机原生系统日历，并在结束时间附带 0 分钟提醒闹铃。
 */
export async function syncDailyRecordToSystemCalendar(
  record: DailyRecord,
  language: SupportedLanguage,
  preferredCalendarId?: string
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
    const rangeText = `${formatMinutes(record.plannedStartMinutes)} - ${formatMinutes(record.plannedEndMinutes)}`;
    const title = `${t.appName} · 16+8 (${statusLabel})`;
    const notes = [
      `${t.calendar.windowRange}: ${rangeText}`,
      `${t.calendar.waterLabel}: ${record.waterCups} ${t.common.cupsUnit}`,
      `${t.calendar.mealsLabel}: ${record.meals.length}`,
    ].join('\n');

    // 若已存在旧事件，尝试更新；否则新建
    if (record.systemCalendarEventId) {
      try {
        const existingEvent = await Calendar.ExpoCalendarEvent.get(record.systemCalendarEventId);
        await existingEvent.update({
          title,
          startDate: start,
          endDate: end,
          notes,
          alarms: [{ relativeOffset: -15 }, { relativeOffset: 0 }],
        });
        return {
          calendarId: calendar.id,
          eventId: existingEvent.id,
          synced: true,
        };
      } catch {
        // 旧事件可能已被用户手动删除，重新创建
      }
    }

    const createdEvent = await calendar.createEvent({
      title,
      startDate: start,
      endDate: end,
      notes,
      alarms: [{ relativeOffset: -15 }, { relativeOffset: 0 }],
    });

    return {
      calendarId: calendar.id,
      eventId: createdEvent.id,
      synced: true,
    };
  } catch {
    return { synced: false };
  }
}

/**
 * 为本周 7 天批量写入“进食结束提醒”日历闹铃（特别用于 iOS 闹钟同步兜底）
 */
export async function syncWeeklyEndAlarmsToCalendar(
  dateKeys: string[],
  startMinutes: number,
  language: SupportedLanguage,
  preferredCalendarId?: string
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const calendar = await resolveWritableCalendar(preferredCalendarId);
    if (!calendar) return false;
    const t = getTranslation(language);

    for (const dateKey of dateKeys) {
      const { end } = buildWindowBounds(dateKey, startMinutes);
      if (end.getTime() <= Date.now()) continue;
      const alarmEnd = new Date(end.getTime() + 15 * 60 * 1000);
      await calendar.createEvent({
        title: `⏰ ${t.appName} - ${t.notifications.windowEndTitle}`,
        startDate: end,
        endDate: alarmEnd,
        notes: t.notifications.windowEndBody,
        alarms: [{ relativeOffset: 0 }],
      });
    }
    return true;
  } catch {
    return false;
  }
}

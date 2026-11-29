import { Platform } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import { getTranslation } from '@/src/i18n';
import type { AppSettings, DailyRecord, WeeklyPlan } from '@/src/types';
import { syncWeeklyPlanToSystemCalendar, type WeeklyCalendarSyncResult } from './calendarSync';
import { requestNotificationPermission, rescheduleAllNotifications } from './notifications';

export type AlarmSyncMode = 'both' | 'start' | 'end';

export interface AlarmSyncResult {
  success: boolean;
  platform: 'android' | 'ios' | 'web';
  calendarSync?: WeeklyCalendarSyncResult;
  message: string;
}

/** 系统闹钟能力（仅 Android 可写入系统时钟 App） */
export function getSystemAlarmStatusLabel(): { granted: boolean; label: string } {
  if (Platform.OS === 'android') {
    return { granted: true, label: 'SET_ALARM' };
  }
  return { granted: false, label: Platform.OS };
}

async function launchAndroidSetAlarm(
  hour: number,
  minute: number,
  message: string,
  skipUi: boolean
): Promise<boolean> {
  // Android Calendar.SUNDAY = 1 ... Calendar.SATURDAY = 7（每日重复）
  const allWeekdays = [1, 2, 3, 4, 5, 6, 7];
  try {
    await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
      extra: {
        'android.intent.extra.alarm.HOUR': hour,
        'android.intent.extra.alarm.MINUTES': minute,
        'android.intent.extra.alarm.MESSAGE': message,
        'android.intent.extra.alarm.DAYS': allWeekdays,
        'android.intent.extra.alarm.VIBRATE': true,
        'android.intent.extra.alarm.SKIP_UI': skipUi,
      },
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * 同步每日「开吃 + 结束」提醒：
 * - 双端：排程常规本地通知（带铃声，跟随系统静音/专注模式，不做穿透）；
 * - Android：额外写入系统时钟 App 的每日闹钟；
 * - iOS：不使用 AlarmKit（其会强制穿透静音/专注），开启日历同步时一并写入系统日历。
 */
export async function syncEndTimeToSystemAlarm(
  plan: WeeklyPlan,
  settings: AppSettings,
  dailyRecords: Record<string, DailyRecord> = {},
  mode: AlarmSyncMode = 'both'
): Promise<AlarmSyncResult> {
  const t = getTranslation(settings.language);

  if (Platform.OS === 'web') {
    return { success: false, platform: 'web', message: t.common.notAvailableWeb };
  }

  const granted = await requestNotificationPermission();
  const count = granted ? await rescheduleAllNotifications(settings, plan) : 0;

  if (Platform.OS === 'android') {
    const startHour = Math.floor(plan.startMinutes / 60);
    const startMinute = plan.startMinutes % 60;
    const endHour = Math.floor(plan.endMinutes / 60);
    const endMinute = plan.endMinutes % 60;
    const startMsg = `${t.appName} ${t.notifications.windowStartTitle}`;
    const endMsg = `${t.appName} ${t.notifications.windowEndTitle}`;

    if (mode === 'start') {
      await launchAndroidSetAlarm(startHour, startMinute, startMsg, false);
    } else if (mode === 'end') {
      await launchAndroidSetAlarm(endHour, endMinute, endMsg, false);
    } else {
      const silentStartOk = await launchAndroidSetAlarm(startHour, startMinute, startMsg, true);
      const silentEndOk = await launchAndroidSetAlarm(endHour, endMinute, endMsg, true);
      if (!silentStartOk && !silentEndOk) {
        await launchAndroidSetAlarm(endHour, endMinute, endMsg, false);
      }
    }

    return { success: true, platform: 'android', message: t.today.alarmSyncedAndroid };
  }

  // iOS：常规通知 + 可选系统日历
  let calendarSync: WeeklyCalendarSyncResult | undefined;
  if (settings.calendarSyncEnabled) {
    calendarSync = await syncWeeklyPlanToSystemCalendar(
      plan,
      dailyRecords,
      settings.language,
      settings.timeFormat,
      settings.systemCalendarId
    );
  }

  return {
    success: granted,
    platform: 'ios',
    calendarSync,
    message: granted
      ? `${t.today.alarmSyncedIos} (${count})`
      : `${t.common.failed} · ${t.settings.permNotification}: ${t.common.denied}`,
  };
}

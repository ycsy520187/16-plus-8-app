import { Platform } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import {
  alarmKit,
  getAlarmKitAuthorization,
  isAlarmKitAvailable,
  requestAlarmKitAuthorization,
} from '@klyftig/alarm-kit';
import { formatTemplate, getTranslation } from '@/src/i18n';
import type { AppSettings, DailyRecord, WeeklyPlan } from '@/src/types';
import {
  addDays,
  buildWindowBounds,
  formatMinutes,
  getCycleDateKeys,
  parseDateKey,
} from '@/src/utils/time';
import { syncWeeklyPlanToSystemCalendar, type WeeklyCalendarSyncResult } from './calendarSync';
import { requestNotificationPermission, rescheduleAllNotifications } from './notifications';

export type AlarmSyncMode = 'both' | 'start' | 'end';

export interface AlarmSyncResult {
  success: boolean;
  platform: 'android' | 'ios' | 'web';
  usedNativeAlarmKit?: boolean;
  calendarSync?: WeeklyCalendarSyncResult;
  message: string;
}

/** 返回当前设备的系统闹钟能力标签（供设置页权限中心展示） */
export function getSystemAlarmStatusLabel(): { granted: boolean; label: string } {
  if (Platform.OS === 'android') {
    return { granted: true, label: 'SET_ALARM' };
  }
  if (Platform.OS === 'ios') {
    if (isAlarmKitAvailable()) {
      const auth = getAlarmKitAuthorization();
      if (auth === 'authorized') return { granted: true, label: 'AlarmKit' };
      return { granted: false, label: 'AlarmKit' };
    }
    return { granted: true, label: 'Time-Sensitive' };
  }
  return { granted: false, label: 'Web' };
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
 * 在 iOS 26+ 上调用原生 Apple AlarmKit，为当前自定义 7 天周期写入：
 * - 每日开始（开吃）系统级闹钟
 * - 每日结束（封口）系统级闹钟
 * - 第 8 天 09:00 周期到期重新开启系统级闹钟
 */
async function scheduleIosNativeAlarmKit(
  plan: WeeklyPlan,
  settings: AppSettings,
  mode: AlarmSyncMode
): Promise<boolean> {
  if (Platform.OS !== 'ios' || !isAlarmKitAvailable()) {
    return false;
  }

  const auth = await requestAlarmKitAuthorization();
  if (auth !== 'authorized') {
    return false;
  }

  const t = getTranslation(settings.language);
  const nowMs = Date.now();
  const dateKeys = getCycleDateKeys(plan.weekStartDate);
  const startLabel = formatMinutes(plan.startMinutes, settings.timeFormat);
  const endLabel = formatMinutes(plan.endMinutes, settings.timeFormat);

  try {
    if (mode === 'both') {
      alarmKit.cancelAll();
    }

    let scheduled = 0;

    for (const dateKey of dateKeys) {
      const { start, end } = buildWindowBounds(dateKey, plan.startMinutes);

      if ((mode === 'both' || mode === 'start') && start.getTime() > nowMs + 15_000) {
        await alarmKit.schedule(
          `168_start_${dateKey}`,
          start.getTime(),
          `${t.notifications.windowStartTitle} (${startLabel})`
        );
        scheduled += 1;
      }

      if ((mode === 'both' || mode === 'end') && end.getTime() > nowMs + 15_000) {
        await alarmKit.schedule(
          `168_end_${dateKey}`,
          end.getTime(),
          `${t.notifications.windowEndTitle} (${endLabel})`
        );
        scheduled += 1;
      }
    }

    // 到期次日 09:00 提醒主人重新设置下一周
    const renewalDay = addDays(parseDateKey(plan.weekEndDate), 1);
    const renewalAt = new Date(
      renewalDay.getFullYear(),
      renewalDay.getMonth(),
      renewalDay.getDate(),
      9,
      0,
      0,
      0
    );
    if (renewalAt.getTime() > nowMs + 15_000) {
      await alarmKit.schedule(
        `168_renewal_${plan.weekId}`,
        renewalAt.getTime(),
        t.notifications.cycleRenewalTitle
      );
      scheduled += 1;
    }

    return scheduled > 0;
  } catch {
    return false;
  }
}

/**
 * 双端同步每日「开始 + 结束」系统闹钟与 App 定时提醒：
 * - Android：安排系统级 AlarmClock 通知（含开吃/封口/喝水/到期）并调用原生 SET_ALARM 写入每日开始与结束闹钟；
 * - iOS：安排 Time-Sensitive 强提醒（含开吃/封口/喝水/到期）；在 iOS 26+ 原生构建上直接通过 Apple AlarmKit
 *        写入本 7 天周期的每日开始/结束及到期系统闹钟（穿透静音与专注模式），低版本或未授权自动优雅降级。
 */
export async function syncEndTimeToSystemAlarm(
  plan: WeeklyPlan,
  settings: AppSettings,
  dailyRecords: Record<string, DailyRecord> = {},
  mode: AlarmSyncMode = 'both'
): Promise<AlarmSyncResult> {
  const t = getTranslation(settings.language);
  const startHour = Math.floor(plan.startMinutes / 60);
  const startMinute = plan.startMinutes % 60;
  const endHour = Math.floor(plan.endMinutes / 60);
  const endMinute = plan.endMinutes % 60;

  if (Platform.OS === 'web') {
    return {
      success: false,
      platform: 'web',
      message: t.common.notAvailableWeb,
    };
  }

  // 双端先确保全部本地定时通知（开吃/封口/喝水节点/周期到期）已排程
  await requestNotificationPermission();
  await rescheduleAllNotifications(settings, plan);

  if (Platform.OS === 'android') {
    const startMsg = `${t.appName} - ${t.notifications.windowStartTitle}`;
    const endMsg = `${t.appName} - ${t.notifications.windowEndTitle}`;

    if (mode === 'start') {
      await launchAndroidSetAlarm(startHour, startMinute, startMsg, false);
    } else if (mode === 'end') {
      await launchAndroidSetAlarm(endHour, endMinute, endMsg, false);
    } else {
      // 同时同步开始与结束：先尝试静默写入开始闹钟，再拉起结束闹钟（兼容绝大多数国产及原生时钟 App）
      const silentStartOk = await launchAndroidSetAlarm(startHour, startMinute, startMsg, true);
      const silentEndOk = await launchAndroidSetAlarm(endHour, endMinute, endMsg, true);
      if (!silentStartOk && !silentEndOk) {
        await launchAndroidSetAlarm(endHour, endMinute, endMsg, false);
      }
    }

    return {
      success: true,
      platform: 'android',
      message: t.today.alarmSyncedAndroid,
    };
  }

  // iOS 平台：优先调用原生 AlarmKit（iOS 26+），并同步整周日历（若用户开启）
  const usedNativeAlarmKit = await scheduleIosNativeAlarmKit(plan, settings, mode);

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
    success: true,
    platform: 'ios',
    usedNativeAlarmKit,
    calendarSync,
    message: usedNativeAlarmKit
      ? formatTemplate(t.today.alarmSyncedIosAlarmKit, {})
      : t.today.alarmSyncedIos,
  };
}

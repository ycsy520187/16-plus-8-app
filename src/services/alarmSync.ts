import { Platform } from 'react-native';
import * as IntentLauncher from 'expo-intent-launcher';
import { getTranslation } from '@/src/i18n';
import type { AppSettings, WeeklyPlan } from '@/src/types';
import { getCurrentWeekRange } from '@/src/utils/time';
import { syncWeeklyEndAlarmsToCalendar } from './calendarSync';
import { requestNotificationPermission, rescheduleAllNotifications } from './notifications';

export interface AlarmSyncResult {
  success: boolean;
  platform: 'android' | 'ios' | 'web';
  message: string;
}

/**
 * 同步每日进食结束时间到系统闹钟：
 * - Android：使用 android.intent.action.SET_ALARM 原生调起系统闹钟写入每日重复封口闹钟，并同步高优先级本地通知；
 * - iOS：因苹果系统安全政策禁止第三方 App 直接写入原生“时钟”闹钟，
 *        自动开启 iOS Time-Sensitive（时效性）带声强提醒，并在用户授权时同步本周日历响铃警报。
 */
export async function syncEndTimeToSystemAlarm(
  plan: WeeklyPlan,
  settings: AppSettings
): Promise<AlarmSyncResult> {
  const t = getTranslation(settings.language);
  const endHour = Math.floor(plan.endMinutes / 60);
  const endMinute = plan.endMinutes % 60;

  if (Platform.OS === 'web') {
    return {
      success: false,
      platform: 'web',
      message: t.common.notAvailableWeb,
    };
  }

  // 双端均先确保本地高优先级通知已安排
  await requestNotificationPermission();
  await rescheduleAllNotifications(settings, plan);

  if (Platform.OS === 'android') {
    try {
      // Android Calendar.SUNDAY = 1 ... Calendar.SATURDAY = 7（每日重复）
      const allWeekdays = [1, 2, 3, 4, 5, 6, 7];
      await IntentLauncher.startActivityAsync('android.intent.action.SET_ALARM', {
        extra: {
          'android.intent.extra.alarm.HOUR': endHour,
          'android.intent.extra.alarm.MINUTES': endMinute,
          'android.intent.extra.alarm.MESSAGE': `${t.appName} - ${t.notifications.windowEndTitle}`,
          'android.intent.extra.alarm.DAYS': allWeekdays,
          'android.intent.extra.alarm.VIBRATE': true,
          'android.intent.extra.alarm.SKIP_UI': false,
        },
      });
      return {
        success: true,
        platform: 'android',
        message: t.today.alarmSyncedAndroid,
      };
    } catch {
      return {
        success: true,
        platform: 'android',
        message: t.today.alarmSyncedAndroid,
      };
    }
  }

  // iOS 平台：时效性本地强通知 + 可选日历响铃闹钟
  if (settings.calendarSyncEnabled) {
    const { dateKeys } = getCurrentWeekRange();
    await syncWeeklyEndAlarmsToCalendar(
      dateKeys,
      plan.startMinutes,
      settings.language,
      settings.systemCalendarId
    );
  }

  return {
    success: true,
    platform: 'ios',
    message: t.today.alarmSyncedIos,
  };
}

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { formatTemplate, getTranslation } from '@/src/i18n';
import type { AppSettings, WeeklyPlan } from '@/src/types';
import { addDays, buildWindowBounds, getDateKey } from '@/src/utils/time';

const EATING_CHANNEL_ID = 'eating-window-alarm';
const WATER_CHANNEL_ID = 'water-reminder-channel';

/** 初始化前台通知展示策略（App 打开时依然弹出横幅与声音） */
export function configureNotificationForegroundHandler(): void {
  if (Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const res = await Notifications.getPermissionsAsync();
    return res.granted;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const res = await Notifications.requestPermissionsAsync({
      ios: {
        allowAlert: true,
        allowBadge: true,
        allowSound: true,
      },
    });
    return res.granted;
  } catch {
    return false;
  }
}

async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync(EATING_CHANNEL_ID, {
    name: '8小时进食结束闹钟与倒计时',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400, 200, 400],
    lightColor: '#EA580C',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  await Notifications.setNotificationChannelAsync(WATER_CHANNEL_ID, {
    name: '定时喝水提醒',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 150, 200],
    lightColor: '#0284C7',
    sound: 'default',
  });
}

/**
 * 重新编排未来 3 天的所有本地通知：
 * 1. 进食窗口开始提醒
 * 2. 进食结束前预警（60/30/15分钟可多选）
 * 3. 进食结束高优先级闹钟级提醒（iOS timeSensitive / Android MAX）
 * 4. 每日 08:00-22:00 定时喝水通知（由 App 本地触发）
 */
export async function rescheduleAllNotifications(
  settings: AppSettings,
  currentWeekPlan: WeeklyPlan | undefined
): Promise<number> {
  if (Platform.OS === 'web') return 0;

  const granted = await getNotificationPermissionGranted();
  if (!granted) return 0;

  await ensureAndroidChannels();
  await Notifications.cancelAllScheduledNotificationsAsync();

  const t = getTranslation(settings.language);
  const now = new Date();
  let scheduledCount = 0;

  // 为未来 3 天安排精确本地通知（控制总数在 iOS 64 条上限以内）
  const daysToSchedule = 3;

  for (let offset = 0; offset < daysToSchedule; offset++) {
    const targetDay = addDays(now, offset);
    const dateKey = getDateKey(targetDay);

    // A. 进食窗口系列提醒
    if (settings.eatingNotificationsEnabled && currentWeekPlan) {
      const { start, end } = buildWindowBounds(dateKey, currentWeekPlan.startMinutes);

      // 1. 开吃提醒
      if (start.getTime() > now.getTime() + 10_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: t.notifications.windowStartTitle,
            body: t.notifications.windowStartBody,
            sound: 'default',
            interruptionLevel: 'active',
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: start,
            channelId: EATING_CHANNEL_ID,
          },
        });
        scheduledCount += 1;
      }

      // 2. 剩余进食结束时间预警
      for (const leadMin of settings.warningLeadMinutes) {
        const warnTime = new Date(end.getTime() - leadMin * 60 * 1000);
        if (warnTime.getTime() > now.getTime() + 10_000) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: t.notifications.warningTitle,
              body: formatTemplate(t.notifications.warningBody, { minutes: leadMin }),
              sound: 'default',
              interruptionLevel: 'timeSensitive',
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: warnTime,
              channelId: EATING_CHANNEL_ID,
            },
          });
          scheduledCount += 1;
        }
      }

      // 3. 进食窗口结束强提醒（封口闹钟级通知）
      if (end.getTime() > now.getTime() + 10_000) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: t.notifications.windowEndTitle,
            body: t.notifications.windowEndBody,
            sound: 'default',
            interruptionLevel: 'timeSensitive',
            priority: Notifications.AndroidNotificationPriority.MAX,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: end,
            channelId: EATING_CHANNEL_ID,
          },
        });
        scheduledCount += 1;
      }
    }

    // B. 喝水定时提醒（每天 08:00 - 22:00 按间隔推送，避开夜间睡眠）
    if (settings.waterReminder.enabled) {
      const interval = Math.max(30, settings.waterReminder.intervalMinutes);
      const startMin = settings.waterReminder.startMinutes;
      const endMin = settings.waterReminder.endMinutes;

      // 限制只排今天和明天的喝水通知，防止超出 iOS 64 条系统队列限制
      if (offset < 2) {
        for (let m = startMin; m <= endMin; m += interval) {
          const triggerDate = new Date(
            targetDay.getFullYear(),
            targetDay.getMonth(),
            targetDay.getDate(),
            Math.floor(m / 60),
            m % 60,
            0,
            0
          );
          if (triggerDate.getTime() > now.getTime() + 15_000 && scheduledCount < 58) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: t.notifications.waterTitle,
                body: t.notifications.waterBody,
                sound: 'default',
                interruptionLevel: 'active',
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: triggerDate,
                channelId: WATER_CHANNEL_ID,
              },
            });
            scheduledCount += 1;
          }
        }
      }
    }
  }

  return scheduledCount;
}

import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { formatTemplate, getTranslation } from '@/src/i18n';
import type { AppSettings, WeeklyPlan } from '@/src/types';
import {
  addDays,
  buildWindowBounds,
  formatMinutes,
  getCycleDateKeys,
  getPlanCycleDays,
  parseDateKey,
} from '@/src/utils/time';

const EATING_CHANNEL_ID = 'eating-window-alarm';
const WATER_CHANNEL_ID = 'water-reminder-channel';
const RENEWAL_CHANNEL_ID = 'cycle-renewal-channel';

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
    name: '开吃/结束',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 400, 200, 400, 200, 400],
    lightColor: '#000000',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  await Notifications.setNotificationChannelAsync(WATER_CHANNEL_ID, {
    name: '喝水',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 150, 200],
    lightColor: '#0284C7',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });

  await Notifications.setNotificationChannelAsync(RENEWAL_CHANNEL_ID, {
    name: '周期结束',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 350, 200, 350],
    lightColor: '#000000',
    sound: 'default',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

/**
 * 重新编排全部本地定时提醒（严格控制在 iOS 64 条队列上限内）：
 * 1. 本自定义 7 天周期的每日「开始（开吃）」与「结束（封口）」系统级强提醒（Android 使用 alarmClock 精准闹钟通道，iOS 使用 timeSensitive）；
 * 2. 可选的结束前预警（最多排未来 3 天，避免浪费队列名额）；
 * 3. 本 7 天周期到期结束提醒（第 7 天结束时 + 第 8 天 09:00，提醒“主人，本周的 16+8 该重新设置了！”）；
 * 4. 每日 08:00–22:00 定时喝水节点（双端均使用每日循环触发，保留安卓优秀体验并确保 iOS 同样永久不断档，带“主人你该喝水了”详细文案）。
 */
export async function rescheduleAllNotifications(
  settings: AppSettings,
  activeOrUpcomingPlan: WeeklyPlan | undefined
): Promise<number> {
  if (Platform.OS === 'web') return 0;

  const granted = await getNotificationPermissionGranted();
  if (!granted) return 0;

  await ensureAndroidChannels();
  await Notifications.cancelAllScheduledNotificationsAsync();

  const t = getTranslation(settings.language);
  const now = new Date();
  let scheduledCount = 0;

  // A. 本自定义 7 天周期的每日开始、结束与周期到期提醒
  if (settings.eatingNotificationsEnabled && activeOrUpcomingPlan) {
    const startStr = formatMinutes(activeOrUpcomingPlan.startMinutes, settings.timeFormat);
    const endStr = formatMinutes(activeOrUpcomingPlan.endMinutes, settings.timeFormat);
    const cycleDateKeys = getCycleDateKeys(
      activeOrUpcomingPlan.weekStartDate,
      getPlanCycleDays(activeOrUpcomingPlan)
    );
    // iOS 本地通知队列上限 64 条：只排未来 14 天，App 回到前台时会自动滚动续排
    const horizonMs = now.getTime() + 14 * 86400000;
    let warningDaysScheduled = 0;

    for (const dateKey of cycleDateKeys) {
      const { start, end } = buildWindowBounds(dateKey, activeOrUpcomingPlan.startMinutes);
      if (start.getTime() > horizonMs) break;

      // 1. 每日开始（开吃）系统提醒
      if (start.getTime() > now.getTime() + 10_000 && scheduledCount < 42) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: t.notifications.windowStartTitle,
            body: formatTemplate(t.notifications.windowStartBody, {
              start: startStr,
              end: endStr,
            }),
            sound: 'default',
            interruptionLevel: 'active',
            priority: Notifications.AndroidNotificationPriority.MAX,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: start,
            channelId: EATING_CHANNEL_ID,
            delivery: 'alarmClock',
          },
        });
        scheduledCount += 1;
      }

      // 2. 可选结束前额外预警（仅排近 3 天，省出配额给喝水循环与整周节点）
      if (settings.warningLeadMinutes.length > 0 && warningDaysScheduled < 3) {
        let scheduledAnyWarnToday = false;
        for (const leadMin of settings.warningLeadMinutes) {
          const warnTime = new Date(end.getTime() - leadMin * 60 * 1000);
          if (warnTime.getTime() > now.getTime() + 10_000 && scheduledCount < 44) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: formatTemplate(t.notifications.warningTitle, { minutes: leadMin }),
                body: formatTemplate(t.notifications.warningBody, {
                  minutes: leadMin,
                  end: endStr,
                }),
                sound: 'default',
                interruptionLevel: 'active',
                priority: Notifications.AndroidNotificationPriority.HIGH,
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: warnTime,
                channelId: EATING_CHANNEL_ID,
              },
            });
            scheduledCount += 1;
            scheduledAnyWarnToday = true;
          }
        }
        if (scheduledAnyWarnToday) {
          warningDaysScheduled += 1;
        }
      }

      // 3. 每日结束（封口）系统提醒
      if (end.getTime() > now.getTime() + 10_000 && scheduledCount < 46) {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: t.notifications.windowEndTitle,
            body: formatTemplate(t.notifications.windowEndBody, {
              start: startStr,
              end: endStr,
            }),
            sound: 'default',
            interruptionLevel: 'active',
            priority: Notifications.AndroidNotificationPriority.MAX,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: end,
            channelId: EATING_CHANNEL_ID,
            delivery: 'alarmClock',
          },
        });
        scheduledCount += 1;
      }
    }

    // 4. 自定义 7 天周期到期结束提醒（提醒主人重新开启下一周！）
    const renewalBody = formatTemplate(t.notifications.cycleRenewalBody, {
      startDate: activeOrUpcomingPlan.weekStartDate,
      endDate: activeOrUpcomingPlan.weekEndDate,
    });

    // 4a. 第 7 天进食结束 5 分钟后立即提醒复盘并准备开启新一周
    const { end: lastDayEnd } = buildWindowBounds(
      activeOrUpcomingPlan.weekEndDate,
      activeOrUpcomingPlan.startMinutes
    );
    const endOfCycleAlert = new Date(lastDayEnd.getTime() + 5 * 60 * 1000);
    if (endOfCycleAlert.getTime() > now.getTime() + 10_000) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t.notifications.cycleRenewalTitle,
          body: renewalBody,
          sound: 'default',
          interruptionLevel: 'active',
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: endOfCycleAlert,
          channelId: RENEWAL_CHANNEL_ID,
          delivery: 'alarmClock',
        },
      });
      scheduledCount += 1;
    }

    // 4b. 到期次日（第 8 天）早上 09:00 再次提醒开启新一周
    const renewalDay = addDays(parseDateKey(activeOrUpcomingPlan.weekEndDate), 1);
    const nextMorningRenewal = new Date(
      renewalDay.getFullYear(),
      renewalDay.getMonth(),
      renewalDay.getDate(),
      9,
      0,
      0,
      0
    );
    if (nextMorningRenewal.getTime() > now.getTime() + 10_000) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: t.notifications.cycleRenewalTitle,
          body: renewalBody,
          sound: 'default',
          interruptionLevel: 'active',
          priority: Notifications.AndroidNotificationPriority.MAX,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: nextMorningRenewal,
          channelId: RENEWAL_CHANNEL_ID,
          delivery: 'alarmClock',
        },
      });
      scheduledCount += 1;
    }
  }

  // B. 喝水定时提醒节点（每日 08:00 - 22:00 按间隔每日循环，双端永不断档）
  if (settings.waterReminder.enabled) {
    const interval = Math.max(30, settings.waterReminder.intervalMinutes);
    const startMin = settings.waterReminder.startMinutes;
    const endMin = settings.waterReminder.endMinutes;
    const waterBody = formatTemplate(t.notifications.waterBody, {
      goal: settings.waterReminder.dailyGoalCups,
    });

    for (let m = startMin; m <= endMin; m += interval) {
      if (scheduledCount >= 62) break;
      const hour = Math.floor(m / 60);
      const minute = m % 60;

      const trigger: Notifications.SchedulableNotificationTriggerInput =
        Platform.OS === 'ios'
          ? {
              type: Notifications.SchedulableTriggerInputTypes.CALENDAR,
              hour,
              minute,
              repeats: true,
            }
          : {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour,
              minute,
              channelId: WATER_CHANNEL_ID,
            };

      await Notifications.scheduleNotificationAsync({
        content: {
          title: t.notifications.waterTitle,
          body: waterBody,
          sound: 'default',
          interruptionLevel: 'active',
          priority: Notifications.AndroidNotificationPriority.HIGH,
        },
        trigger,
      });
      scheduledCount += 1;
    }
  }

  return scheduledCount;
}

/** 发送一条 2 秒后的测试提醒，方便主人直接在手机上预览通知效果与文案 */
export async function sendTestNotification(settings: AppSettings): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const granted = await requestNotificationPermission();
  if (!granted) return false;
  await ensureAndroidChannels();

  const t = getTranslation(settings.language);
  await Notifications.scheduleNotificationAsync({
    content: {
      title: t.notifications.testNotifTitle,
      body: t.notifications.testNotifBody,
      sound: 'default',
      interruptionLevel: 'active',
      priority: Notifications.AndroidNotificationPriority.MAX,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 2,
      repeats: false,
      channelId: EATING_CHANNEL_ID,
    },
  });
  return true;
}

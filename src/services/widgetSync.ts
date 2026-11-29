import { Platform } from 'react-native';
import { addUserInteractionListener } from 'expo-widgets';
import { getTranslation } from '@/src/i18n';
import type { AppSettings, DailyRecord, LiveWindowStatus, WeeklyPlan } from '@/src/types';
import {
  formatDurationHMS,
  formatMinutes,
  getCycleRemainingDays,
} from '@/src/utils/time';
import FastingWidget from '@/src/widgets/FastingWidget';
import type { FastingWidgetProps } from '@/src/widgets/types';

/** 构造桌面组件快照数据 */
export function buildWidgetProps(
  plan: WeeklyPlan | undefined,
  todayRecord: DailyRecord | undefined,
  liveStatus: LiveWindowStatus,
  settings: AppSettings,
  now: Date
): FastingWidgetProps {
  const t = getTranslation(settings.language);
  const waterCups = todayRecord?.waterCups ?? 0;
  const waterGoal = settings.waterReminder.dailyGoalCups;
  const remainingDays = plan ? getCycleRemainingDays(plan, now) : -1;

  const windowText = plan
    ? `${formatMinutes(plan.startMinutes, settings.timeFormat)}–${formatMinutes(
        plan.endMinutes,
        settings.timeFormat
      )}`
    : t.widget.noPlan;

  const nowMs = now.getTime();
  const targetTimestampMs =
    liveStatus.phase === 'no_plan'
      ? 0
      : nowMs + Math.max(0, Math.floor(liveStatus.remainingSeconds)) * 1000;
  const startTimestampMs =
    liveStatus.phase === 'no_plan'
      ? 0
      : nowMs - Math.max(0, Math.floor(liveStatus.elapsedSeconds)) * 1000;

  // 格式化为 HH:MM（Android 桌面组件显示）
  const hms = formatDurationHMS(liveStatus.remainingSeconds);
  const timeDisplayText = hms.slice(0, 5);

  return {
    waterCups,
    waterGoal,
    remainingDays,
    phase: liveStatus.phase,
    startTimestampMs,
    targetTimestampMs,
    timeDisplayText,
    windowText,
    waterLabel: t.widget.water,
    daysLeftLabel: t.widget.daysLeft,
    eatLeftLabel: t.widget.eatLeft,
    toStartLabel: t.widget.toStart,
    noPlanLabel: t.widget.noPlan,
    daysUnit: t.common.daysUnit,
    cupsUnit: t.common.cupsUnit,
  };
}

/** 推送最新状态到桌面组件（安全包裹，避免未构建原生模块时报错） */
export function syncHomeWidget(
  plan: WeeklyPlan | undefined,
  todayRecord: DailyRecord | undefined,
  liveStatus: LiveWindowStatus,
  settings: AppSettings,
  now: Date = new Date()
): void {
  if (Platform.OS === 'web') return;
  try {
    const props = buildWidgetProps(plan, todayRecord, liveStatus, settings, now);
    FastingWidget.updateSnapshot(props);
  } catch {
    // 忽略 Expo Go 或未预编译原生环境下的异常
  }
}

/** 监听桌面组件交互事件（如点击「喝水 +1」） */
export function subscribeWidgetInteractions(onAddWater: () => void): () => void {
  if (Platform.OS === 'web') return () => {};
  try {
    const sub = addUserInteractionListener((event) => {
      if (event.source === 'FastingWidget' && event.target === 'add_water') {
        onAddWater();
      }
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

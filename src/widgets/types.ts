export type WidgetPhase = 'no_plan' | 'before_window' | 'eating' | 'after_window';

export interface FastingWidgetProps {
  waterCups: number;
  waterGoal: number;
  /** 剩余天数，-1 表示未开始 */
  remainingDays: number;
  phase: WidgetPhase;
  /** 倒计时区间起点（毫秒时间戳） */
  startTimestampMs: number;
  /** 倒计时区间终点（毫秒时间戳） */
  targetTimestampMs: number;
  /** 预格式化的剩余时间或窗口文本 */
  timeDisplayText: string;
  /** 每日窗口范围，如 10:00–18:00 */
  windowText: string;
  /** 本地化文案 */
  waterLabel: string;
  daysLeftLabel: string;
  eatLeftLabel: string;
  toStartLabel: string;
  noPlanLabel: string;
  daysUnit: string;
  cupsUnit: string;
}

export const DEFAULT_WIDGET_PROPS: FastingWidgetProps = {
  waterCups: 0,
  waterGoal: 8,
  remainingDays: -1,
  phase: 'no_plan',
  startTimestampMs: 0,
  targetTimestampMs: 0,
  timeDisplayText: '--:--',
  windowText: '--:--',
  waterLabel: '喝水',
  daysLeftLabel: '剩余天数',
  eatLeftLabel: '剩余进食',
  toStartLabel: '距开吃',
  noPlanLabel: '未开始',
  daysUnit: '天',
  cupsUnit: '杯',
};

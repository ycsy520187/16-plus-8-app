import type { DailyRecord, LiveWindowStatus, TimeFormat, WeeklyPlan } from '@/src/types';

export const EATING_WINDOW_MINUTES = 8 * 60; // 480 分钟（8小时进食窗口）
export const FASTING_WINDOW_MINUTES = 16 * 60; // 960 分钟（16小时休息窗口）
export const CYCLE_DAYS = 7; // 默认周期天数
/** 可选周期天数（目标天数 = 周期天数） */
export const CYCLE_OPTIONS = [7, 14, 21] as const;

/** 由计划起止日期推算周期天数（兼容旧 7 天计划） */
export function getPlanCycleDays(plan: { weekStartDate: string; weekEndDate: string }): number {
  const start = parseDateKey(plan.weekStartDate);
  const end = parseDateKey(plan.weekEndDate);
  const diff = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  return diff > 0 ? diff : CYCLE_DAYS;
}

export function pad2(n: number): string {
  return String(Math.floor(Math.abs(n))).padStart(2, '0');
}

/** 返回本地日期字符串 YYYY-MM-DD */
export function getDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** 解析 YYYY-MM-DD 为本地零点 Date */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/** 给本地 Date 增加天数 */
export function addDays(date: Date, days: number): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 0, 0, 0, 0);
  return d;
}

/**
 * 获取周一作为一周第一天的周起始日期（本地时间）
 */
export function getMondayOfWeek(date: Date = new Date()): Date {
  const day = date.getDay(); // 0=周日, 1=周一, ... 6=周六
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

/** 获取指定日期所在周的 7 天 YYYY-MM-DD 数组（周一到周日） */
export function getWeekDateKeys(date: Date = new Date()): string[] {
  const monday = getMondayOfWeek(date);
  return Array.from({ length: 7 }, (_, i) => getDateKey(addDays(monday, i)));
}

/** 计算 ISO 8601 周 ID，例如 "2026-W48" */
export function getIsoWeekId(date: Date = new Date()): string {
  const target = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${pad2(weekNo)}`;
}

/** 获取下周的 ISO Week ID 及下周一 Date */
export function getNextWeekInfo(now: Date = new Date()): {
  weekId: string;
  monday: Date;
  mondayKey: string;
  sundayKey: string;
} {
  const currentMonday = getMondayOfWeek(now);
  const nextMonday = addDays(currentMonday, 7);
  const nextSunday = addDays(nextMonday, 6);
  return {
    weekId: getIsoWeekId(nextMonday),
    monday: nextMonday,
    mondayKey: getDateKey(nextMonday),
    sundayKey: getDateKey(nextSunday),
  };
}

/** 计算本周一与本周日的 YYYY-MM-DD（保留兼容） */
export function getCurrentWeekRange(now: Date = new Date()): {
  weekId: string;
  startDate: string;
  endDate: string;
  dateKeys: string[];
} {
  const monday = getMondayOfWeek(now);
  const sunday = addDays(monday, 6);
  return {
    weekId: getIsoWeekId(now),
    startDate: getDateKey(monday),
    endDate: getDateKey(sunday),
    dateKeys: getWeekDateKeys(now),
  };
}

/** 根据起始日期生成连续 N 天 YYYY-MM-DD 数组 */
export function getCycleDateKeys(startDateKey: string, days: number = CYCLE_DAYS): string[] {
  const start = parseDateKey(startDateKey);
  return Array.from({ length: days }, (_, i) => getDateKey(addDays(start, i)));
}

/** 根据起始日期计算完整 N 天周期信息（含到期次日 renewalDateKey） */
export function getCycleRangeFromStart(
  startDateKey: string,
  days: number = CYCLE_DAYS
): {
  weekId: string;
  startDate: string;
  endDate: string;
  dateKeys: string[];
  renewalDateKey: string;
} {
  const start = parseDateKey(startDateKey);
  const normalizedStart = getDateKey(start);
  const end = addDays(start, days - 1);
  const renewal = addDays(start, days);
  return {
    weekId: `cycle_${normalizedStart}`,
    startDate: normalizedStart,
    endDate: getDateKey(end),
    dateKeys: getCycleDateKeys(normalizedStart, days),
    renewalDateKey: getDateKey(renewal),
  };
}

/** 根据当前周期推算下一周期的默认起止范围 */
export function getNextCycleRange(
  currentPlan?: WeeklyPlan,
  now: Date = new Date(),
  days?: number
): {
  weekId: string;
  startDate: string;
  endDate: string;
  dateKeys: string[];
  renewalDateKey: string;
} {
  const length = days ?? (currentPlan ? getPlanCycleDays(currentPlan) : CYCLE_DAYS);
  const nextStart = currentPlan
    ? getDateKey(addDays(parseDateKey(currentPlan.weekEndDate), 1))
    : getDateKey(addDays(now, CYCLE_DAYS));
  return getCycleRangeFromStart(nextStart, length);
}

/** 查找当前日期正处于进行中的已锁定 7 天周期 */
export function findActiveWeeklyPlan(
  weeklyPlans: Record<string, WeeklyPlan>,
  now: Date = new Date()
): WeeklyPlan | undefined {
  const todayKey = getDateKey(now);
  const matches = Object.values(weeklyPlans).filter(
    (plan) => plan.weekStartDate <= todayKey && todayKey <= plan.weekEndDate
  );
  if (matches.length === 0) return undefined;
  return matches.sort((a, b) => (a.lockedAt < b.lockedAt ? 1 : -1))[0];
}

/** 查找已锁定但尚未开始的未来 7 天周期（例如用户自定义从明天开始） */
export function findUpcomingWeeklyPlan(
  weeklyPlans: Record<string, WeeklyPlan>,
  now: Date = new Date()
): WeeklyPlan | undefined {
  const todayKey = getDateKey(now);
  const upcoming = Object.values(weeklyPlans).filter((plan) => plan.weekStartDate > todayKey);
  if (upcoming.length === 0) return undefined;
  return upcoming.sort((a, b) => (a.weekStartDate > b.weekStartDate ? 1 : -1))[0];
}

/** 查找最近一个已经到期结束的历史 7 天周期 */
export function findLastExpiredWeeklyPlan(
  weeklyPlans: Record<string, WeeklyPlan>,
  now: Date = new Date()
): WeeklyPlan | undefined {
  const todayKey = getDateKey(now);
  const expired = Object.values(weeklyPlans).filter((plan) => plan.weekEndDate < todayKey);
  if (expired.length === 0) return undefined;
  return expired.sort((a, b) => (a.weekEndDate < b.weekEndDate ? 1 : -1))[0];
}

/** 返回某个日期对应的周一=0 ... 周日=6 索引，用于自定义起始日下的星期标签 */
export function getWeekdayMon0Index(dateKey: string): number {
  const d = parseDateKey(dateKey);
  return (d.getDay() + 6) % 7;
}

/** 返回周期剩余天数（含今天，最小为 0） */
export function getCycleRemainingDays(plan: WeeklyPlan, now: Date = new Date()): number {
  const today = parseDateKey(getDateKey(now));
  const end = parseDateKey(plan.weekEndDate);
  const diffDays = Math.floor((end.getTime() - today.getTime()) / 86400000) + 1;
  return Math.max(0, diffDays);
}

/** 计算给定日期属于计划的第几天（1~N），若未开始返回 0，已结束返回 N+1 */
export function getCycleDayNumber(plan: WeeklyPlan, now: Date = new Date()): number {
  const total = getPlanCycleDays(plan);
  const today = parseDateKey(getDateKey(now));
  const start = parseDateKey(plan.weekStartDate);
  const diff = Math.floor((today.getTime() - start.getTime()) / 86400000) + 1;
  if (diff < 1) return 0;
  if (diff > total) return total + 1;
  return diff;
}

/** 由开始分钟自动推算 8 小时后的结束分钟（0~1439） */
export function calcEndMinutes(startMinutes: number): number {
  return (startMinutes + EATING_WINDOW_MINUTES) % 1440;
}

/** 将分钟数格式化为 24h 或 12h 字符串 */
export function formatMinutes(totalMinutes: number, format: TimeFormat = '24h'): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  if (format === '24h') {
    return `${pad2(h)}:${pad2(m)}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

/** 格式化 ISO 时间戳为时分 */
export function formatIsoTime(iso: string, format: TimeFormat = '24h'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return formatMinutes(d.getHours() * 60 + d.getMinutes(), format);
}

/** 格式化 ISO 完整精确时间戳（含年月日与时分秒），用于餐食照片水印与删除留痕 */
export function formatFullTimestamp(iso: string, format: TimeFormat = '24h'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--';
  const datePart = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const h = d.getHours();
  const m = pad2(d.getMinutes());
  const s = pad2(d.getSeconds());
  if (format === '24h') {
    return `${datePart} ${pad2(h)}:${m}:${s}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${datePart} ${h12}:${m}:${s} ${suffix}`;
}

/** 格式化秒数为 HH:MM:SS */
export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
}

/** 根据指定日期与分钟数构造本地 Date（若跨午夜则自动 +1 天） */
export function buildWindowBounds(dateKey: string, startMinutes: number): {
  start: Date;
  end: Date;
  crossesMidnight: boolean;
} {
  const base = parseDateKey(dateKey);
  const start = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    Math.floor(startMinutes / 60),
    startMinutes % 60,
    0,
    0
  );
  const end = new Date(start.getTime() + EATING_WINDOW_MINUTES * 60 * 1000);
  const crossesMidnight = startMinutes + EATING_WINDOW_MINUTES >= 1440;
  return { start, end, crossesMidnight };
}

/** 计算当前时刻相对于本周锁定计划的实时状态 */
export function computeLiveWindowStatus(
  plan: WeeklyPlan | undefined,
  todayRecord: DailyRecord | undefined,
  now: Date = new Date()
): LiveWindowStatus {
  if (!plan) {
    return {
      phase: 'no_plan',
      windowStart: null,
      windowEnd: null,
      remainingSeconds: 0,
      elapsedSeconds: 0,
      progress: 0,
    };
  }

  const todayKey = getDateKey(now);
  const { start, end } = buildWindowBounds(todayKey, plan.startMinutes);

  // 如果用户今天已经手动提前结束打卡，直接视作今日进食窗口已结束
  if (todayRecord?.completed && todayRecord.actualEndAt) {
    const nextStart = new Date(start.getTime() + 24 * 3600 * 1000);
    const totalRest = Math.max(1, (nextStart.getTime() - new Date(todayRecord.actualEndAt).getTime()) / 1000);
    const elapsed = Math.max(0, (now.getTime() - new Date(todayRecord.actualEndAt).getTime()) / 1000);
    const remaining = Math.max(0, (nextStart.getTime() - now.getTime()) / 1000);
    return {
      phase: 'after_window',
      windowStart: start,
      windowEnd: end,
      remainingSeconds: remaining,
      elapsedSeconds: elapsed,
      progress: Math.min(1, elapsed / totalRest),
    };
  }

  const nowMs = now.getTime();
  if (nowMs < start.getTime()) {
    const prevEnd = new Date(end.getTime() - 24 * 3600 * 1000);
    const total = Math.max(1, (start.getTime() - prevEnd.getTime()) / 1000);
    const remaining = Math.max(0, (start.getTime() - nowMs) / 1000);
    const elapsed = Math.max(0, total - remaining);
    return {
      phase: 'before_window',
      windowStart: start,
      windowEnd: end,
      remainingSeconds: remaining,
      elapsedSeconds: elapsed,
      progress: Math.min(1, elapsed / total),
    };
  }

  if (nowMs >= start.getTime() && nowMs <= end.getTime()) {
    const total = EATING_WINDOW_MINUTES * 60;
    const elapsed = Math.max(0, (nowMs - start.getTime()) / 1000);
    const remaining = Math.max(0, (end.getTime() - nowMs) / 1000);
    return {
      phase: 'eating',
      windowStart: start,
      windowEnd: end,
      remainingSeconds: remaining,
      elapsedSeconds: elapsed,
      progress: Math.min(1, elapsed / total),
    };
  }

  // 今日窗口已过，进入 16 小时休止期
  const nextStart = new Date(start.getTime() + 24 * 3600 * 1000);
  const total = FASTING_WINDOW_MINUTES * 60;
  const elapsed = Math.max(0, (nowMs - end.getTime()) / 1000);
  const remaining = Math.max(0, (nextStart.getTime() - nowMs) / 1000);
  return {
    phase: 'after_window',
    windowStart: start,
    windowEnd: end,
    remainingSeconds: remaining,
    elapsedSeconds: elapsed,
    progress: Math.min(1, elapsed / total),
  };
}

/** 计算连续打卡达标天数（从今天或昨天往前连续计算） */
export function calculateCurrentStreak(
  dailyRecords: Record<string, DailyRecord>,
  now: Date = new Date()
): number {
  let streak = 0;
  const todayKey = getDateKey(now);
  let cursor = parseDateKey(todayKey);

  // 如果今天尚未完成，允许从昨天开始算连续记录
  if (!dailyRecords[todayKey]?.completed) {
    cursor = addDays(cursor, -1);
  }

  while (true) {
    const key = getDateKey(cursor);
    if (dailyRecords[key]?.completed) {
      streak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }
  return streak;
}

/** 统计总达标天数 */
export function calculateTotalCompletedDays(dailyRecords: Record<string, DailyRecord>): number {
  return Object.values(dailyRecords).filter((r) => r.completed).length;
}

/** 获取指定周的达标天数统计（兼容自定义起始日 7 天周期与旧 ISO 周记录） */
export function getWeekAssessmentStats(
  weekId: string,
  plan: WeeklyPlan | undefined,
  dailyRecords: Record<string, DailyRecord>
): {
  completedDays: number;
  targetDays: number;
  passed: boolean;
  totalMeals: number;
  totalWaterCups: number;
} {
  const records = Object.values(dailyRecords).filter((r) => {
    if (plan) {
      return (
        r.weekId === plan.weekId ||
        (r.date >= plan.weekStartDate && r.date <= plan.weekEndDate)
      );
    }
    return r.weekId === weekId;
  });
  const completedDays = records.filter((r) => r.completed).length;
  const targetDays = plan?.targetDays ?? 5;
  const totalMeals = records.reduce((acc, r) => acc + r.meals.length, 0);
  const totalWaterCups = records.reduce((acc, r) => acc + r.waterCups, 0);
  return {
    completedDays,
    targetDays,
    passed: completedDays >= targetDays,
    totalMeals,
    totalWaterCups,
  };
}

/** 生成某年某月的日历网格（周一在第一列，返回 35 或 42 格） */
export function buildMonthGrid(year: number, monthIndex0: number): (string | null)[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const lastDay = new Date(year, monthIndex0 + 1, 0);
  const firstWeekdayMon0 = (firstDay.getDay() + 6) % 7; // 周一=0 ... 周日=6
  const totalDays = lastDay.getDate();

  const cells: (string | null)[] = [];
  for (let i = 0; i < firstWeekdayMon0; i++) {
    cells.push(null);
  }
  for (let d = 1; d <= totalDays; d++) {
    cells.push(`${year}-${pad2(monthIndex0 + 1)}-${pad2(d)}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

/** 预设可选的每日开始时间点（每半小时一档，05:00 ~ 16:00） */
export function getPresetStartOptions(): number[] {
  const options: number[] = [];
  for (let m = 5 * 60; m <= 16 * 60; m += 30) {
    options.push(m);
  }
  return options;
}

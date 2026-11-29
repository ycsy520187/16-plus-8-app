import { getDateKey, parseDateKey } from './time';

export interface ChinaHolidayInfo {
  /** 完整节日名称 */
  name: string;
  /** 日历格子内极简简称（2字） */
  shortName: string;
}

/**
 * 中国法定节假日放假安排（离线内置 2025 / 2026 / 2027 年，纯本地无网络请求）
 */
const HOLIDAY_MAP: Record<string, ChinaHolidayInfo> = {
  // ===== 2025 年 =====
  '2025-01-01': { name: '元旦', shortName: '元旦' },
  '2025-01-28': { name: '春节', shortName: '除夕' },
  '2025-01-29': { name: '春节', shortName: '春节' },
  '2025-01-30': { name: '春节', shortName: '春节' },
  '2025-01-31': { name: '春节', shortName: '春节' },
  '2025-02-01': { name: '春节', shortName: '春节' },
  '2025-02-02': { name: '春节', shortName: '春节' },
  '2025-02-03': { name: '春节', shortName: '春节' },
  '2025-02-04': { name: '春节', shortName: '春节' },
  '2025-04-04': { name: '清明节', shortName: '清明' },
  '2025-04-05': { name: '清明节', shortName: '清明' },
  '2025-04-06': { name: '清明节', shortName: '清明' },
  '2025-05-01': { name: '劳动节', shortName: '劳动' },
  '2025-05-02': { name: '劳动节', shortName: '劳动' },
  '2025-05-03': { name: '劳动节', shortName: '劳动' },
  '2025-05-04': { name: '劳动节', shortName: '劳动' },
  '2025-05-05': { name: '劳动节', shortName: '劳动' },
  '2025-05-31': { name: '端午节', shortName: '端午' },
  '2025-06-01': { name: '端午节', shortName: '端午' },
  '2025-06-02': { name: '端午节', shortName: '端午' },
  '2025-10-01': { name: '国庆节', shortName: '国庆' },
  '2025-10-02': { name: '国庆节', shortName: '国庆' },
  '2025-10-03': { name: '国庆节', shortName: '国庆' },
  '2025-10-04': { name: '国庆节', shortName: '国庆' },
  '2025-10-05': { name: '国庆节', shortName: '国庆' },
  '2025-10-06': { name: '中秋节', shortName: '中秋' },
  '2025-10-07': { name: '国庆节', shortName: '国庆' },
  '2025-10-08': { name: '国庆节', shortName: '国庆' },

  // ===== 2026 年 =====
  '2026-01-01': { name: '元旦', shortName: '元旦' },
  '2026-01-02': { name: '元旦', shortName: '元旦' },
  '2026-01-03': { name: '元旦', shortName: '元旦' },
  '2026-02-16': { name: '春节', shortName: '除夕' },
  '2026-02-17': { name: '春节', shortName: '春节' },
  '2026-02-18': { name: '春节', shortName: '春节' },
  '2026-02-19': { name: '春节', shortName: '春节' },
  '2026-02-20': { name: '春节', shortName: '春节' },
  '2026-02-21': { name: '春节', shortName: '春节' },
  '2026-02-22': { name: '春节', shortName: '春节' },
  '2026-02-23': { name: '春节', shortName: '春节' },
  '2026-04-04': { name: '清明节', shortName: '清明' },
  '2026-04-05': { name: '清明节', shortName: '清明' },
  '2026-04-06': { name: '清明节', shortName: '清明' },
  '2026-05-01': { name: '劳动节', shortName: '劳动' },
  '2026-05-02': { name: '劳动节', shortName: '劳动' },
  '2026-05-03': { name: '劳动节', shortName: '劳动' },
  '2026-05-04': { name: '劳动节', shortName: '劳动' },
  '2026-05-05': { name: '劳动节', shortName: '劳动' },
  '2026-06-19': { name: '端午节', shortName: '端午' },
  '2026-06-20': { name: '端午节', shortName: '端午' },
  '2026-06-21': { name: '端午节', shortName: '端午' },
  '2026-09-25': { name: '中秋节', shortName: '中秋' },
  '2026-09-26': { name: '中秋节', shortName: '中秋' },
  '2026-09-27': { name: '中秋节', shortName: '中秋' },
  '2026-10-01': { name: '国庆节', shortName: '国庆' },
  '2026-10-02': { name: '国庆节', shortName: '国庆' },
  '2026-10-03': { name: '国庆节', shortName: '国庆' },
  '2026-10-04': { name: '国庆节', shortName: '国庆' },
  '2026-10-05': { name: '国庆节', shortName: '国庆' },
  '2026-10-06': { name: '国庆节', shortName: '国庆' },
  '2026-10-07': { name: '国庆节', shortName: '国庆' },

  // ===== 2027 年 =====
  '2027-01-01': { name: '元旦', shortName: '元旦' },
  '2027-01-02': { name: '元旦', shortName: '元旦' },
  '2027-01-03': { name: '元旦', shortName: '元旦' },
  '2027-02-05': { name: '春节', shortName: '除夕' },
  '2027-02-06': { name: '春节', shortName: '春节' },
  '2027-02-07': { name: '春节', shortName: '春节' },
  '2027-02-08': { name: '春节', shortName: '春节' },
  '2027-02-09': { name: '春节', shortName: '春节' },
  '2027-02-10': { name: '春节', shortName: '春节' },
  '2027-02-11': { name: '春节', shortName: '春节' },
  '2027-02-12': { name: '春节', shortName: '春节' },
  '2027-04-04': { name: '清明节', shortName: '清明' },
  '2027-04-05': { name: '清明节', shortName: '清明' },
  '2027-04-06': { name: '清明节', shortName: '清明' },
  '2027-05-01': { name: '劳动节', shortName: '劳动' },
  '2027-05-02': { name: '劳动节', shortName: '劳动' },
  '2027-05-03': { name: '劳动节', shortName: '劳动' },
  '2027-05-04': { name: '劳动节', shortName: '劳动' },
  '2027-05-05': { name: '劳动节', shortName: '劳动' },
  '2027-06-09': { name: '端午节', shortName: '端午' },
  '2027-06-10': { name: '端午节', shortName: '端午' },
  '2027-06-11': { name: '端午节', shortName: '端午' },
  '2027-09-15': { name: '中秋节', shortName: '中秋' },
  '2027-09-16': { name: '中秋节', shortName: '中秋' },
  '2027-09-17': { name: '中秋节', shortName: '中秋' },
  '2027-10-01': { name: '国庆节', shortName: '国庆' },
  '2027-10-02': { name: '国庆节', shortName: '国庆' },
  '2027-10-03': { name: '国庆节', shortName: '国庆' },
  '2027-10-04': { name: '国庆节', shortName: '国庆' },
  '2027-10-05': { name: '国庆节', shortName: '国庆' },
  '2027-10-06': { name: '国庆节', shortName: '国庆' },
  '2027-10-07': { name: '国庆节', shortName: '国庆' },
};

/** 获取指定日期的中国法定节假日信息 */
export function getChinaHoliday(dateKey: string): ChinaHolidayInfo | null {
  if (HOLIDAY_MAP[dateKey]) return HOLIDAY_MAP[dateKey];
  // 其他年份固定公历法定节假日兜底
  const mmdd = dateKey.slice(5);
  if (mmdd === '01-01') return { name: '元旦', shortName: '元旦' };
  if (mmdd === '05-01') return { name: '劳动节', shortName: '劳动' };
  if (mmdd === '10-01' || mmdd === '10-02' || mmdd === '10-03') {
    return { name: '国庆节', shortName: '国庆' };
  }
  return null;
}

/** 获取当天或近期（默认未来 45 天内）最近的一个中国法定节假日，用于日历页节假日提醒 */
export function getNextChinaHoliday(
  now: Date = new Date(),
  maxLookaheadDays: number = 45
): { dateKey: string; holiday: ChinaHolidayInfo; daysUntil: number } | null {
  const todayKey = getDateKey(now);
  const today = parseDateKey(todayKey);

  for (let offset = 0; offset <= maxLookaheadDays; offset++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    const dk = getDateKey(d);
    const holiday = getChinaHoliday(dk);
    if (holiday) {
      return { dateKey: dk, holiday, daysUntil: offset };
    }
  }
  return null;
}

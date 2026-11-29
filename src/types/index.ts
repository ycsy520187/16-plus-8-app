export type SupportedLanguage = 'zh-CN' | 'en-US' | 'ja-JP' | 'ko-KR';

export type TimeFormat = '24h' | '12h';

/**
 * 周考核周期计划（用户自定义起始日期的连续 7 天为一个考核周期）
 * 一旦锁定，本 7 天周期内禁止修改起止时间，到期结束后提醒重新开启，也可提前预约下一周期。
 */
export interface WeeklyPlan {
  /** 周期唯一标识，自定义周期为 "cycle_YYYY-MM-DD"（兼容旧 ISO 周标识如 "2026-W48"） */
  weekId: string;
  /** 本周期第 1 天日期 "YYYY-MM-DD"（由用户自定义） */
  weekStartDate: string;
  /** 本周期第 7 天日期 "YYYY-MM-DD"（自动为起始日 + 6 天） */
  weekEndDate: string;
  /** 每日进食开始时间（从 00:00 起的分钟数，如 10:00 => 600） */
  startMinutes: number;
  /** 每日进食结束时间（从 00:00 起的分钟数，固定为 (startMinutes + 480) % 1440） */
  endMinutes: number;
  /** 锁定时间戳（存在即表示本周期已锁定，不可再改） */
  lockedAt: string;
  /** 本周期考核目标达标天数 */
  targetDays: number;
  /** 本周期记录的今日体重（每个周期仅可录入一次） */
  cycleWeight?: string;
  /** 本周期体重录入时间戳（ISO） */
  cycleWeightRecordedAt?: string;
  /** 整周写入手机系统日历后的事件 ID 映射（key: YYYY-MM-DD -> eventId） */
  systemCalendarEventIds?: Record<string, string>;
  /** 周期到期后次日“重新设置下一周”的系统日历提醒事件 ID */
  systemCalendarRenewalEventId?: string;
}

/** 下周预约计划（当前 7 天周期到期后的次日 00:00 自动生效并锁定） */
export interface NextWeekDraft {
  targetWeekId: string;
  /** 下一周期起始日期 "YYYY-MM-DD"（默认衔接在当前周期结束次日） */
  startDate?: string;
  /** 下一周期结束日期 "YYYY-MM-DD" */
  endDate?: string;
  startMinutes: number;
  endMinutes: number;
  targetDays: number;
  savedAt: string;
}

export interface MealPhoto {
  id: string;
  /** 本地持久化或相册 URI */
  localUri: string;
  /** 写入手机专属相册后的系统 Asset ID（如有） */
  albumAssetId?: string;
  /** 专属相册名称 */
  albumName?: string;
  /** 拍摄时间戳（ISO） */
  takenAt: string;
  /** 餐食备注 */
  note: string;
  /** 是否处于当日 8 小时进食窗口内拍摄 */
  withinWindow: boolean;
  /** 照片是否已被用户删除（或从手机相册移除），保留打卡时间留痕 */
  deleted?: boolean;
  /** 检测到/执行删除的时间戳（ISO） */
  deletedAt?: string;
}

export interface DailyRecord {
  /** 日期 "YYYY-MM-DD" */
  date: string;
  /** 所属周 ID */
  weekId: string;
  /** 当天所属计划的起止分钟 */
  plannedStartMinutes: number;
  plannedEndMinutes: number;
  /** 实际开始进食时间戳（ISO） */
  actualStartAt?: string;
  /** 实际结束进食时间戳（ISO） */
  actualEndAt?: string;
  /** 是否已完成当日 8 小时窗口打卡 */
  completed: boolean;
  /** 当日是否违反窗口（如窗口外记录） */
  outsideWindowFlag?: boolean;
  /** 当日餐食照片记录 */
  meals: MealPhoto[];
  /** 当日喝水杯数（默认每杯 250ml） */
  waterCups: number;
  /** 当日噗噗打卡次数（每日默认目标 1 次） */
  poopCount?: number;
  /** 当日体重（每日仅可录入一次） */
  todayWeight?: string;
  /** 当日体重录入时间戳（ISO） */
  todayWeightRecordedAt?: string;
  /** 系统日历事件 ID（若已同步到手机原生系统日历） */
  systemCalendarEventId?: string;
}

export interface WaterReminderConfig {
  enabled: boolean;
  /** 喝水提醒间隔（分钟：60 / 90 / 120） */
  intervalMinutes: number;
  /** 每日开始提醒时间（分钟，默认 08:00 => 480） */
  startMinutes: number;
  /** 每日结束提醒时间（分钟，默认 22:00 => 1320） */
  endMinutes: number;
  /** 每日喝水目标杯数（默认 8 杯 = 2000ml） */
  dailyGoalCups: number;
}

export interface AppSettings {
  language: SupportedLanguage;
  timeFormat: TimeFormat;
  /** 是否开启进食窗口提醒通知 */
  eatingNotificationsEnabled: boolean;
  /** 结束前预警分钟列表，例如 [60, 30, 15] */
  warningLeadMinutes: number[];
  /** 是否自动同步打卡记录到手机原生系统日历 */
  calendarSyncEnabled: boolean;
  /** 系统专属日历 ID */
  systemCalendarId?: string;
  /** 手机专属相册名称 */
  albumName: string;
  /** 是否自动将餐食拍照保存到手机专属相册 */
  saveToDedicatedAlbum: boolean;
  /** 是否在锁定时尝试同步系统闹钟（Android 支持原生闹钟写入，iOS 采用时效性强提醒） */
  alarmSyncEnabled: boolean;
  /** 上次同步系统闹钟的时间记录 */
  lastAlarmSyncedAt?: string;
  /** 初始体重（纯数字字符串，锁定后不可更改） */
  initialWeight?: string;
  /** 初始体重是否已锁定 */
  initialWeightLocked?: boolean;
  /** 喝水提醒设置 */
  waterReminder: WaterReminderConfig;
}

export interface PersistedAppState {
  settings: AppSettings;
  /** key 为 weekId，保存每周已锁定的计划（含历史周） */
  weeklyPlans: Record<string, WeeklyPlan>;
  /** 预约的下周计划 */
  nextWeekDraft: NextWeekDraft | null;
  /** key 为 YYYY-MM-DD，保存每日打卡与拍照、喝水记录 */
  dailyRecords: Record<string, DailyRecord>;
}

export type WindowPhase = 'no_plan' | 'before_window' | 'eating' | 'after_window';

export interface LiveWindowStatus {
  phase: WindowPhase;
  /** 今日计划窗口开始时间（Date） */
  windowStart: Date | null;
  /** 今日计划窗口结束时间（Date） */
  windowEnd: Date | null;
  /** 距离当前阶段结束还剩多少秒 */
  remainingSeconds: number;
  /** 当前阶段已过去多少秒 */
  elapsedSeconds: number;
  /** 进度 0~1 */
  progress: number;
}

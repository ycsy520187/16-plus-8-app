import AsyncStorage from '@react-native-async-storage/async-storage';
import { detectDeviceLanguage } from '@/src/i18n';
import type { AppSettings, PersistedAppState } from '@/src/types';
import {
  findActiveWeeklyPlan,
  getCurrentWeekRange,
  getCycleRangeFromStart,
  getDateKey,
} from '@/src/utils/time';

const STORAGE_KEY = '@sixteen_plus_eight_state_v1';

export function createDefaultSettings(): AppSettings {
  return {
    language: detectDeviceLanguage(),
    timeFormat: '24h',
    eatingNotificationsEnabled: true,
    warningLeadMinutes: [],
    calendarSyncEnabled: false,
    albumName: '16+8',
    saveToDedicatedAlbum: true,
    alarmSyncEnabled: true,
    initialWeight: '',
    initialWeightLocked: false,
    waterReminder: {
      enabled: true,
      intervalMinutes: 120,
      startMinutes: 8 * 60, // 08:00
      endMinutes: 22 * 60, // 22:00
      dailyGoalCups: 8,
    },
  };
}

export function createInitialState(): PersistedAppState {
  return {
    settings: createDefaultSettings(),
    weeklyPlans: {},
    nextWeekDraft: null,
    dailyRecords: {},
  };
}

/**
 * 若当前已到达预约的下一周期起始日且当前没有活跃周期，自动激活并锁定新的 7 天周期。
 */
export function promoteNextWeekDraftIfDue(
  state: PersistedAppState,
  now: Date = new Date()
): PersistedAppState {
  const draft = state.nextWeekDraft;
  if (!draft) return state;

  const todayKey = getDateKey(now);
  const activePlan = findActiveWeeklyPlan(state.weeklyPlans, now);

  // 新版自定义起始日草稿（支持 7 / 14 / 21 天）
  if (draft.startDate) {
    const range = getCycleRangeFromStart(draft.startDate, draft.targetDays);
    // 已完全过期，自动清理草稿
    if (todayKey > range.endDate) {
      return {
        ...state,
        nextWeekDraft: null,
      };
    }
    if (!activePlan && todayKey >= range.startDate && !state.weeklyPlans[range.weekId]) {
      return {
        ...state,
        weeklyPlans: {
          ...state.weeklyPlans,
          [range.weekId]: {
            weekId: range.weekId,
            weekStartDate: range.startDate,
            weekEndDate: range.endDate,
            startMinutes: draft.startMinutes,
            endMinutes: draft.endMinutes,
            targetDays: draft.targetDays,
            lockedAt: now.toISOString(),
          },
        },
        nextWeekDraft: null,
      };
    }
    return state;
  }

  // 向后兼容旧版基于 ISO 周 ID 的预约草稿
  const { weekId, startDate, endDate } = getCurrentWeekRange(now);
  if (draft.targetWeekId === weekId && !activePlan && !state.weeklyPlans[weekId]) {
    return {
      ...state,
      weeklyPlans: {
        ...state.weeklyPlans,
        [weekId]: {
          weekId,
          weekStartDate: startDate,
          weekEndDate: endDate,
          startMinutes: draft.startMinutes,
          endMinutes: draft.endMinutes,
          targetDays: draft.targetDays,
          lockedAt: now.toISOString(),
        },
      },
      nextWeekDraft: null,
    };
  }

  if (draft.targetWeekId < weekId) {
    return {
      ...state,
      nextWeekDraft: null,
    };
  }

  return state;
}

export async function loadPersistedState(): Promise<PersistedAppState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createInitialState();
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAppState>;
    const defaults = createInitialState();
    const merged: PersistedAppState = {
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
        timeFormat: '24h',
        waterReminder: {
          ...defaults.settings.waterReminder,
          ...(parsed.settings?.waterReminder ?? {}),
        },
      },
      weeklyPlans: parsed.weeklyPlans ?? {},
      nextWeekDraft: parsed.nextWeekDraft ?? null,
      dailyRecords: parsed.dailyRecords ?? {},
    };
    return promoteNextWeekDraftIfDue(merged);
  } catch {
    return createInitialState();
  }
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // 忽略存储写入瞬时异常，防止阻塞 UI
  }
}

export async function clearPersistedState(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

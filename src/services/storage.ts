import AsyncStorage from '@react-native-async-storage/async-storage';
import { detectDeviceLanguage } from '@/src/i18n';
import type { AppSettings, PersistedAppState } from '@/src/types';
import { getCurrentWeekRange } from '@/src/utils/time';

const STORAGE_KEY = '@sixteen_plus_eight_state_v1';

export function createDefaultSettings(): AppSettings {
  return {
    language: detectDeviceLanguage(),
    timeFormat: '24h',
    eatingNotificationsEnabled: true,
    warningLeadMinutes: [60, 30, 15],
    calendarSyncEnabled: false,
    albumName: '16+8',
    saveToDedicatedAlbum: true,
    alarmSyncEnabled: true,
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
 * 若当前已经进入新的一周，且存在针对本周的下周预约计划，自动激活并锁定本周计划。
 */
export function promoteNextWeekDraftIfDue(
  state: PersistedAppState,
  now: Date = new Date()
): PersistedAppState {
  const { weekId, startDate, endDate } = getCurrentWeekRange(now);
  const draft = state.nextWeekDraft;
  if (!draft) return state;

  if (draft.targetWeekId === weekId && !state.weeklyPlans[weekId]) {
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

  // 如果预约的是更早的过期周，自动清理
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

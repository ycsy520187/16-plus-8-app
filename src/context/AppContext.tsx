import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { getTranslation, type TranslationDict } from '@/src/i18n';
import { syncEndTimeToSystemAlarm, type AlarmSyncResult } from '@/src/services/alarmSync';
import {
  getCalendarPermissionGranted,
  requestCalendarPermission,
  syncDailyRecordToSystemCalendar,
} from '@/src/services/calendarSync';
import {
  checkMealPhotoAvailability,
  getCameraPermissionGranted,
  getMediaLibraryPermissionGranted,
  removeLocalMealPhotoFile,
  requestCameraPermission,
  requestMediaLibraryPermission,
  saveMealPhotoWithDedicatedAlbum,
} from '@/src/services/media';
import {
  configureNotificationForegroundHandler,
  getNotificationPermissionGranted,
  requestNotificationPermission,
  rescheduleAllNotifications,
} from '@/src/services/notifications';
import {
  clearPersistedState,
  createInitialState,
  loadPersistedState,
  promoteNextWeekDraftIfDue,
  savePersistedState,
} from '@/src/services/storage';
import type {
  AppSettings,
  DailyRecord,
  LiveWindowStatus,
  MealPhoto,
  NextWeekDraft,
  PersistedAppState,
  SupportedLanguage,
  WeeklyPlan,
} from '@/src/types';
import {
  calcEndMinutes,
  computeLiveWindowStatus,
  getCurrentWeekRange,
  getDateKey,
  getNextWeekInfo,
} from '@/src/utils/time';

export interface PermissionSnapshot {
  notifications: boolean;
  camera: boolean;
  mediaLibrary: boolean;
  calendar: boolean;
}

interface AppContextValue {
  ready: boolean;
  now: Date;
  state: PersistedAppState;
  t: TranslationDict;
  currentWeekId: string;
  currentWeekPlan: WeeklyPlan | undefined;
  todayKey: string;
  todayRecord: DailyRecord | undefined;
  liveStatus: LiveWindowStatus;
  permissions: PermissionSnapshot;
  refreshPermissions: () => Promise<PermissionSnapshot>;
  lockCurrentWeekPlan: (startMinutes: number, targetDays: number) => Promise<boolean>;
  saveNextWeekDraft: (startMinutes: number, targetDays: number) => void;
  startTodayEating: () => void;
  completeTodayEating: () => Promise<void>;
  addWaterCup: (delta?: number) => void;
  addMealPhoto: (sourceUri: string, note: string) => Promise<{ savedToAlbum: boolean; meal: MealPhoto }>;
  deleteMealPhoto: (dateKey: string, mealId: string) => Promise<void>;
  markMealPhotoMissing: (dateKey: string, mealId: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateWaterReminder: (patch: Partial<AppSettings['waterReminder']>) => void;
  setLanguage: (lang: SupportedLanguage) => void;
  triggerAlarmSync: () => Promise<AlarmSyncResult | null>;
  syncDayToSystemCalendar: (dateKey: string) => Promise<boolean>;
  rescheduleAlertsNow: () => Promise<number>;
  requestSinglePermission: (kind: keyof PermissionSnapshot) => Promise<boolean>;
  resetAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<PersistedAppState>(() => createInitialState());
  const [now, setNow] = useState<Date>(() => new Date());
  const [permissions, setPermissions] = useState<PermissionSnapshot>({
    notifications: false,
    camera: false,
    mediaLibrary: false,
    calendar: false,
  });

  const refreshPermissions = useCallback(async (): Promise<PermissionSnapshot> => {
    const [notifications, camera, mediaLibrary, calendar] = await Promise.all([
      getNotificationPermissionGranted(),
      getCameraPermissionGranted(),
      getMediaLibraryPermissionGranted(),
      getCalendarPermissionGranted(),
    ]);
    const snap = { notifications, camera, mediaLibrary, calendar };
    setPermissions(snap);
    return snap;
  }, []);

  // 初始化加载本地持久化数据 + 通知前台策略
  useEffect(() => {
    configureNotificationForegroundHandler();
    let mounted = true;
    (async () => {
      const loaded = await loadPersistedState();
      if (!mounted) return;
      setState(loaded);
      setReady(true);
      await refreshPermissions();
    })();
    return () => {
      mounted = false;
    };
  }, [refreshPermissions]);

  // 每秒更新时钟（并自动检查是否跨入新一周以激活下周预约计划）
  useEffect(() => {
    const timer = setInterval(() => {
      const current = new Date();
      setNow(current);
      setState((prev) => {
        const promoted = promoteNextWeekDraftIfDue(prev, current);
        return promoted === prev ? prev : promoted;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // 状态变更自动持久化
  useEffect(() => {
    if (!ready) return;
    void savePersistedState(state);
  }, [state, ready]);

  const { weekId: currentWeekId, startDate: weekStartDate, endDate: weekEndDate } = useMemo(
    () => getCurrentWeekRange(now),
    [now]
  );

  const todayKey = useMemo(() => getDateKey(now), [now]);
  const currentWeekPlan = state.weeklyPlans[currentWeekId];
  const todayRecord = state.dailyRecords[todayKey];

  const liveStatus = useMemo(
    () => computeLiveWindowStatus(currentWeekPlan, todayRecord, now),
    [currentWeekPlan, todayRecord, now]
  );

  const t = useMemo(() => getTranslation(state.settings.language), [state.settings.language]);

  const ensureTodayRecord = useCallback(
    (prev: PersistedAppState, plan: WeeklyPlan): DailyRecord => {
      const existing = prev.dailyRecords[todayKey];
      if (existing) return existing;
      return {
        date: todayKey,
        weekId: currentWeekId,
        plannedStartMinutes: plan.startMinutes,
        plannedEndMinutes: plan.endMinutes,
        completed: false,
        meals: [],
        waterCups: 0,
      };
    },
    [todayKey, currentWeekId]
  );

  /**
   * 锁定本周进食时间计划。一旦锁定，本周内严禁再修改（业务规则强制守卫）。
   */
  const lockCurrentWeekPlan = useCallback(
    async (startMinutes: number, targetDays: number): Promise<boolean> => {
      if (state.weeklyPlans[currentWeekId]) {
        // 本周已锁定，强制拒绝再次修改
        return false;
      }

      const newPlan: WeeklyPlan = {
        weekId: currentWeekId,
        weekStartDate,
        weekEndDate,
        startMinutes,
        endMinutes: calcEndMinutes(startMinutes),
        lockedAt: new Date().toISOString(),
        targetDays: Math.min(7, Math.max(1, targetDays)),
      };

      setState((prev) => ({
        ...prev,
        weeklyPlans: {
          ...prev.weeklyPlans,
          [currentWeekId]: newPlan,
        },
      }));

      // 锁定本周后自动尝试安排提醒通知
      await requestNotificationPermission();
      await rescheduleAllNotifications(state.settings, newPlan);
      await refreshPermissions();
      return true;
    },
    [state.weeklyPlans, state.settings, currentWeekId, weekStartDate, weekEndDate, refreshPermissions]
  );

  /** 预约下周的新进食时间（下周一 00:00 自动生效并锁定） */
  const saveNextWeekDraft = useCallback((startMinutes: number, targetDays: number) => {
    const next = getNextWeekInfo(new Date());
    const draft: NextWeekDraft = {
      targetWeekId: next.weekId,
      startMinutes,
      endMinutes: calcEndMinutes(startMinutes),
      targetDays: Math.min(7, Math.max(1, targetDays)),
      savedAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      nextWeekDraft: draft,
    }));
  }, []);

  /** 记录今日首餐开始时间 */
  const startTodayEating = useCallback(() => {
    if (!currentWeekPlan) return;
    const stamp = new Date().toISOString();
    setState((prev) => {
      const base = ensureTodayRecord(prev, currentWeekPlan);
      return {
        ...prev,
        dailyRecords: {
          ...prev.dailyRecords,
          [todayKey]: {
            ...base,
            actualStartAt: base.actualStartAt ?? stamp,
          },
        },
      };
    });
  }, [currentWeekPlan, ensureTodayRecord, todayKey]);

  /** 收口打卡：完成今日 8 小时进食记录，并在开启同步时自动写入系统日历 */
  const completeTodayEating = useCallback(async () => {
    if (!currentWeekPlan) return;
    const stamp = new Date().toISOString();
    let updatedRecord: DailyRecord | null = null;

    setState((prev) => {
      const base = ensureTodayRecord(prev, currentWeekPlan);
      updatedRecord = {
        ...base,
        actualStartAt: base.actualStartAt ?? stamp,
        actualEndAt: stamp,
        completed: true,
      };
      return {
        ...prev,
        dailyRecords: {
          ...prev.dailyRecords,
          [todayKey]: updatedRecord,
        },
      };
    });

    if (state.settings.calendarSyncEnabled && updatedRecord) {
      const res = await syncDailyRecordToSystemCalendar(
        updatedRecord,
        state.settings.language,
        state.settings.systemCalendarId
      );
      if (res.synced) {
        setState((prev) => {
          const rec = prev.dailyRecords[todayKey];
          if (!rec) return prev;
          return {
            ...prev,
            settings: {
              ...prev.settings,
              systemCalendarId: res.calendarId ?? prev.settings.systemCalendarId,
            },
            dailyRecords: {
              ...prev.dailyRecords,
              [todayKey]: {
                ...rec,
                systemCalendarEventId: res.eventId ?? rec.systemCalendarEventId,
              },
            },
          };
        });
      }
    }
  }, [currentWeekPlan, ensureTodayRecord, todayKey, state.settings]);

  /** 今日喝水打卡（默认 +1 杯，也支持 -1 纠错） */
  const addWaterCup = useCallback(
    (delta: number = 1) => {
      setState((prev) => {
        const existing = prev.dailyRecords[todayKey];
        const fallbackPlan = currentWeekPlan ?? {
          startMinutes: 10 * 60,
          endMinutes: 18 * 60,
        };
        const base: DailyRecord = existing ?? {
          date: todayKey,
          weekId: currentWeekId,
          plannedStartMinutes: fallbackPlan.startMinutes,
          plannedEndMinutes: fallbackPlan.endMinutes,
          completed: false,
          meals: [],
          waterCups: 0,
        };
        return {
          ...prev,
          dailyRecords: {
            ...prev.dailyRecords,
            [todayKey]: {
              ...base,
              waterCups: Math.max(0, base.waterCups + delta),
            },
          },
        };
      });
    },
    [todayKey, currentWeekId, currentWeekPlan]
  );

  /** 拍照/选图记录餐食，并自动存入手机专属相册 */
  const addMealPhoto = useCallback(
    async (sourceUri: string, note: string) => {
      const saveResult = await saveMealPhotoWithDedicatedAlbum(
        sourceUri,
        state.settings.albumName,
        state.settings.saveToDedicatedAlbum
      );

      const withinWindow = liveStatus.phase === 'eating';
      const nowIso = new Date().toISOString();
      const meal: MealPhoto = {
        id: `meal_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
        localUri: saveResult.localUri,
        albumAssetId: saveResult.albumAssetId,
        albumName: saveResult.albumName,
        takenAt: nowIso,
        note: note.trim(),
        withinWindow,
      };

      setState((prev) => {
        const fallbackPlan = currentWeekPlan ?? {
          startMinutes: 10 * 60,
          endMinutes: 18 * 60,
        };
        const base: DailyRecord = prev.dailyRecords[todayKey] ?? {
          date: todayKey,
          weekId: currentWeekId,
          plannedStartMinutes: fallbackPlan.startMinutes,
          plannedEndMinutes: fallbackPlan.endMinutes,
          completed: false,
          meals: [],
          waterCups: 0,
        };

        return {
          ...prev,
          dailyRecords: {
            ...prev.dailyRecords,
            [todayKey]: {
              ...base,
              actualStartAt: base.actualStartAt ?? nowIso,
              outsideWindowFlag: base.outsideWindowFlag || !withinWindow,
              meals: [meal, ...base.meals],
            },
          },
        };
      });

      await refreshPermissions();
      return { savedToAlbum: saveResult.savedToAlbum, meal };
    },
    [state.settings, liveStatus.phase, currentWeekPlan, todayKey, currentWeekId, refreshPermissions]
  );

  const markMealPhotoMissing = useCallback((dateKey: string, mealId: string) => {
    setState((prev) => {
      const rec = prev.dailyRecords[dateKey];
      if (!rec) return prev;
      const target = rec.meals.find((m) => m.id === mealId);
      if (!target || target.deleted) return prev;
      return {
        ...prev,
        dailyRecords: {
          ...prev.dailyRecords,
          [dateKey]: {
            ...rec,
            meals: rec.meals.map((m) =>
              m.id === mealId
                ? {
                    ...m,
                    deleted: true,
                    deletedAt: m.deletedAt ?? new Date().toISOString(),
                  }
                : m
            ),
          },
        },
      };
    });
  }, []);

  /**
   * 扫描本机相册与本地文件：若用户直接在手机相册删除了餐食原图，自动标记为“照片已被删除”并保留原时间戳
   */
  const verifyStoredMealPhotos = useCallback(async (snapshot: PersistedAppState) => {
    if (Platform.OS === 'web') return;
    const entries = Object.entries(snapshot.dailyRecords);
    const updates: { dateKey: string; mealId: string; missing: boolean; resolvedUri?: string }[] = [];

    for (const [dateKey, rec] of entries) {
      for (const meal of rec.meals) {
        if (meal.deleted) continue;
        const status = await checkMealPhotoAvailability(meal);
        if (!status.exists) {
          updates.push({ dateKey, mealId: meal.id, missing: true });
        } else if (status.resolvedUri && status.resolvedUri !== meal.localUri) {
          updates.push({
            dateKey,
            mealId: meal.id,
            missing: false,
            resolvedUri: status.resolvedUri,
          });
        }
      }
    }

    if (updates.length === 0) return;

    setState((prev) => {
      const nextRecords = { ...prev.dailyRecords };
      for (const u of updates) {
        const rec = nextRecords[u.dateKey];
        if (!rec) continue;
        nextRecords[u.dateKey] = {
          ...rec,
          meals: rec.meals.map((m) => {
            if (m.id !== u.mealId) return m;
            if (u.missing) {
              return {
                ...m,
                deleted: true,
                deletedAt: m.deletedAt ?? new Date().toISOString(),
              };
            }
            return u.resolvedUri ? { ...m, localUri: u.resolvedUri } : m;
          }),
        };
      }
      return {
        ...prev,
        dailyRecords: nextRecords,
      };
    });
  }, []);

  const stateRef = useRef(state);
  stateRef.current = state;

  // 启动完成及从后台切回前台时，自动核对手机本地相册照片是否仍存在
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    void verifyStoredMealPhotos(stateRef.current);
    const sub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void verifyStoredMealPhotos(stateRef.current);
      }
    });
    return () => {
      sub.remove();
    };
  }, [ready, verifyStoredMealPhotos]);

  const deleteMealPhoto = useCallback(
    async (dateKey: string, mealId: string) => {
      const target = state.dailyRecords[dateKey]?.meals.find((m) => m.id === mealId);
      if (target && !target.deleted) {
        await removeLocalMealPhotoFile(target);
      }
      markMealPhotoMissing(dateKey, mealId);
    },
    [state.dailyRecords, markMealPhotoMissing]
  );

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
      },
    }));
  }, []);

  const updateWaterReminder = useCallback((patch: Partial<AppSettings['waterReminder']>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        waterReminder: {
          ...prev.settings.waterReminder,
          ...patch,
        },
      },
    }));
  }, []);

  const setLanguage = useCallback((language: SupportedLanguage) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language,
      },
    }));
  }, []);

  const triggerAlarmSync = useCallback(async (): Promise<AlarmSyncResult | null> => {
    if (!currentWeekPlan) return null;
    const res = await syncEndTimeToSystemAlarm(currentWeekPlan, state.settings);
    if (res.success) {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          lastAlarmSyncedAt: new Date().toISOString(),
        },
      }));
    }
    await refreshPermissions();
    return res;
  }, [currentWeekPlan, state.settings, refreshPermissions]);

  const syncDayToSystemCalendar = useCallback(
    async (dateKey: string): Promise<boolean> => {
      const rec = state.dailyRecords[dateKey];
      if (!rec) return false;
      const res = await syncDailyRecordToSystemCalendar(
        rec,
        state.settings.language,
        state.settings.systemCalendarId
      );
      if (res.synced) {
        setState((prev) => {
          const latest = prev.dailyRecords[dateKey];
          if (!latest) return prev;
          return {
            ...prev,
            settings: {
              ...prev.settings,
              systemCalendarId: res.calendarId ?? prev.settings.systemCalendarId,
            },
            dailyRecords: {
              ...prev.dailyRecords,
              [dateKey]: {
                ...latest,
                systemCalendarEventId: res.eventId ?? latest.systemCalendarEventId,
              },
            },
          };
        });
      }
      await refreshPermissions();
      return res.synced;
    },
    [state.dailyRecords, state.settings, refreshPermissions]
  );

  const rescheduleAlertsNow = useCallback(async (): Promise<number> => {
    await requestNotificationPermission();
    const count = await rescheduleAllNotifications(state.settings, currentWeekPlan);
    await refreshPermissions();
    return count;
  }, [state.settings, currentWeekPlan, refreshPermissions]);

  const requestSinglePermission = useCallback(
    async (kind: keyof PermissionSnapshot): Promise<boolean> => {
      let ok = false;
      if (kind === 'notifications') ok = await requestNotificationPermission();
      if (kind === 'camera') ok = await requestCameraPermission();
      if (kind === 'mediaLibrary') ok = await requestMediaLibraryPermission();
      if (kind === 'calendar') ok = await requestCalendarPermission();
      await refreshPermissions();
      return ok;
    },
    [refreshPermissions]
  );

  const resetAllData = useCallback(async () => {
    await clearPersistedState();
    setState(createInitialState());
  }, []);

  const value: AppContextValue = {
    ready,
    now,
    state,
    t,
    currentWeekId,
    currentWeekPlan,
    todayKey,
    todayRecord,
    liveStatus,
    permissions,
    refreshPermissions,
    lockCurrentWeekPlan,
    saveNextWeekDraft,
    startTodayEating,
    completeTodayEating,
    addWaterCup,
    addMealPhoto,
    deleteMealPhoto,
    markMealPhotoMissing,
    updateSettings,
    updateWaterReminder,
    setLanguage,
    triggerAlarmSync,
    syncDayToSystemCalendar,
    rescheduleAlertsNow,
    requestSinglePermission,
    resetAllData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}

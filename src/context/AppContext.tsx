import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { getTranslation, type TranslationDict } from '@/src/i18n';
import {
  getSystemAlarmStatusLabel,
  syncEndTimeToSystemAlarm,
  type AlarmSyncMode,
  type AlarmSyncResult,
} from '@/src/services/alarmSync';
import {
  getCalendarPermissionGranted,
  requestCalendarPermission,
  syncDailyRecordToSystemCalendar,
  syncWeeklyPlanToSystemCalendar,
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
  sendTestNotification,
} from '@/src/services/notifications';
import {
  clearPersistedState,
  createInitialState,
  loadPersistedState,
  promoteNextWeekDraftIfDue,
  savePersistedState,
} from '@/src/services/storage';
import { subscribeWidgetInteractions, syncHomeWidget } from '@/src/services/widgetSync';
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
  findActiveWeeklyPlan,
  findLastExpiredWeeklyPlan,
  findUpcomingWeeklyPlan,
  getCycleRangeFromStart,
  getDateKey,
  getNextCycleRange,
} from '@/src/utils/time';

export interface PermissionSnapshot {
  notifications: boolean;
  camera: boolean;
  mediaLibrary: boolean;
  calendar: boolean;
  alarmGranted: boolean;
  alarmLabel: string;
}

interface AppContextValue {
  ready: boolean;
  now: Date;
  state: PersistedAppState;
  t: TranslationDict;
  currentWeekId: string;
  currentWeekPlan: WeeklyPlan | undefined;
  upcomingWeekPlan: WeeklyPlan | undefined;
  lastExpiredPlan: WeeklyPlan | undefined;
  todayKey: string;
  todayRecord: DailyRecord | undefined;
  liveStatus: LiveWindowStatus;
  permissions: PermissionSnapshot;
  refreshPermissions: () => Promise<PermissionSnapshot>;
  lockCurrentWeekPlan: (
    startMinutes: number,
    targetDays: number,
    startDateKey?: string
  ) => Promise<WeeklyPlan | null>;
  saveNextWeekDraft: (startMinutes: number, targetDays: number, startDateKey?: string) => void;
  startTodayEating: () => void;
  completeTodayEating: () => Promise<void>;
  addWaterCup: (delta?: number) => void;
  addPoopCount: (delta?: number) => void;
  addMealPhoto: (sourceUri: string, note: string) => Promise<{ savedToAlbum: boolean; meal: MealPhoto }>;
  deleteMealPhoto: (dateKey: string, mealId: string) => Promise<void>;
  markMealPhotoMissing: (dateKey: string, mealId: string) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  lockInitialWeight: (weight: string) => boolean;
  recordTodayWeight: (weight: string) => boolean;
  updateWaterReminder: (patch: Partial<AppSettings['waterReminder']>) => void;
  setLanguage: (lang: SupportedLanguage) => void;
  triggerAlarmSync: (mode?: AlarmSyncMode, planOverride?: WeeklyPlan) => Promise<AlarmSyncResult | null>;
  syncCurrentWeekToSystemCalendar: (planOverride?: WeeklyPlan) => Promise<boolean>;
  syncDayToSystemCalendar: (dateKey: string) => Promise<boolean>;
  rescheduleAlertsNow: () => Promise<number>;
  triggerTestNotification: () => Promise<boolean>;
  requestSinglePermission: (kind: 'notifications' | 'camera' | 'mediaLibrary' | 'calendar') => Promise<boolean>;
  resetAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<PersistedAppState>(() => createInitialState());
  const [now, setNow] = useState<Date>(() => new Date());
  const [permissions, setPermissions] = useState<PermissionSnapshot>(() => {
    const alarmStatus = getSystemAlarmStatusLabel();
    return {
      notifications: false,
      camera: false,
      mediaLibrary: false,
      calendar: false,
      alarmGranted: alarmStatus.granted,
      alarmLabel: alarmStatus.label,
    };
  });

  const refreshPermissions = useCallback(async (): Promise<PermissionSnapshot> => {
    const [notifications, camera, mediaLibrary, calendar] = await Promise.all([
      getNotificationPermissionGranted(),
      getCameraPermissionGranted(),
      getMediaLibraryPermissionGranted(),
      getCalendarPermissionGranted(),
    ]);
    const alarmStatus = getSystemAlarmStatusLabel();
    const snap: PermissionSnapshot = {
      notifications,
      camera,
      mediaLibrary,
      calendar,
      alarmGranted: alarmStatus.granted,
      alarmLabel: alarmStatus.label,
    };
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

  // 每秒更新时钟（并自动检查是否到达下一周期起始日以激活预约计划）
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

  const todayKey = useMemo(() => getDateKey(now), [now]);

  const currentWeekPlan = useMemo(
    () => findActiveWeeklyPlan(state.weeklyPlans, now),
    [state.weeklyPlans, now]
  );

  const upcomingWeekPlan = useMemo(
    () => findUpcomingWeeklyPlan(state.weeklyPlans, now),
    [state.weeklyPlans, now]
  );

  const lastExpiredPlan = useMemo(
    () => findLastExpiredWeeklyPlan(state.weeklyPlans, now),
    [state.weeklyPlans, now]
  );

  const currentWeekId = useMemo(
    () => currentWeekPlan?.weekId ?? getCycleRangeFromStart(todayKey).weekId,
    [currentWeekPlan, todayKey]
  );

  const scheduleTargetPlan = currentWeekPlan ?? upcomingWeekPlan;
  const todayRecord = state.dailyRecords[todayKey];

  const liveStatus = useMemo(
    () => computeLiveWindowStatus(currentWeekPlan, todayRecord, now),
    [currentWeekPlan, todayRecord, now]
  );

  const t = useMemo(() => getTranslation(state.settings.language), [state.settings.language]);

  // 当提醒相关设置或当前周期变更时，静默刷新本地定时提醒（不主动弹权限框）
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      void rescheduleAllNotifications(state.settings, scheduleTargetPlan);
    }, 500);
    return () => clearTimeout(timer);
  }, [
    ready,
    state.settings.language,
    state.settings.timeFormat,
    state.settings.eatingNotificationsEnabled,
    state.settings.warningLeadMinutes,
    state.settings.waterReminder.enabled,
    state.settings.waterReminder.intervalMinutes,
    state.settings.waterReminder.startMinutes,
    state.settings.waterReminder.endMinutes,
    state.settings.waterReminder.dailyGoalCups,
    scheduleTargetPlan,
  ]);

  const ensureTodayRecord = useCallback(
    (prev: PersistedAppState, plan: WeeklyPlan): DailyRecord => {
      const existing = prev.dailyRecords[todayKey];
      if (existing) return existing;
      return {
        date: todayKey,
        weekId: plan.weekId,
        plannedStartMinutes: plan.startMinutes,
        plannedEndMinutes: plan.endMinutes,
        completed: false,
        meals: [],
        waterCups: 0,
      };
    },
    [todayKey]
  );

  const applyWeeklyCalendarSyncToState = useCallback(
    (
      weekId: string,
      calendarId: string | undefined,
      eventIds: Record<string, string>,
      renewalEventId: string | undefined
    ) => {
      setState((prev) => {
        const plan = prev.weeklyPlans[weekId];
        if (!plan) return prev;
        const nextDailyRecords = { ...prev.dailyRecords };
        for (const [dk, evId] of Object.entries(eventIds)) {
          if (nextDailyRecords[dk]) {
            nextDailyRecords[dk] = {
              ...nextDailyRecords[dk],
              systemCalendarEventId: evId,
            };
          }
        }
        return {
          ...prev,
          settings: {
            ...prev.settings,
            systemCalendarId: calendarId ?? prev.settings.systemCalendarId,
          },
          weeklyPlans: {
            ...prev.weeklyPlans,
            [weekId]: {
              ...plan,
              systemCalendarEventIds: {
                ...(plan.systemCalendarEventIds ?? {}),
                ...eventIds,
              },
              systemCalendarRenewalEventId: renewalEventId ?? plan.systemCalendarRenewalEventId,
            },
          },
          dailyRecords: nextDailyRecords,
        };
      });
    },
    []
  );

  /**
   * 锁定用户自定义的 7 / 14 / 21 天进食周期计划（目标天数 = 周期天数）。
   * 一旦锁定，本周期内严禁再修改；锁定后自动安排常规提醒，并在开启时同步到系统日历。
   */
  const lockCurrentWeekPlan = useCallback(
    async (
      startMinutes: number,
      targetDays: number,
      startDateKey?: string
    ): Promise<WeeklyPlan | null> => {
      const cycleDays = [7, 14, 21].includes(targetDays) ? targetDays : 7;
      const range = getCycleRangeFromStart(startDateKey ?? todayKey, cycleDays);

      // 业务规则守卫：若所选周期与已有锁定周期重叠，拒绝覆盖修改
      const hasOverlap = Object.values(state.weeklyPlans).some(
        (p) => !(range.endDate < p.weekStartDate || range.startDate > p.weekEndDate)
      );
      if (hasOverlap) {
        return null;
      }

      const newPlan: WeeklyPlan = {
        weekId: range.weekId,
        weekStartDate: range.startDate,
        weekEndDate: range.endDate,
        startMinutes,
        endMinutes: calcEndMinutes(startMinutes),
        lockedAt: new Date().toISOString(),
        targetDays: cycleDays,
      };

      setState((prev) => ({
        ...prev,
        weeklyPlans: {
          ...prev.weeklyPlans,
          [range.weekId]: newPlan,
        },
      }));

      // 锁定后自动安排 App 每日开始/结束、喝水节点与 7 天到期开启提醒
      await requestNotificationPermission();
      await rescheduleAllNotifications(state.settings, newPlan);

      // 若已开启系统日历同步，一次性写入本周全部 7 天 + 第 8 天到期提醒
      if (state.settings.calendarSyncEnabled && Platform.OS !== 'web') {
        const calRes = await syncWeeklyPlanToSystemCalendar(
          newPlan,
          state.dailyRecords,
          state.settings.language,
          state.settings.timeFormat,
          state.settings.systemCalendarId
        );
        if (calRes.synced) {
          applyWeeklyCalendarSyncToState(
            newPlan.weekId,
            calRes.calendarId,
            calRes.eventIds,
            calRes.renewalEventId
          );
        }
      }

      await refreshPermissions();
      return newPlan;
    },
    [
      todayKey,
      state.weeklyPlans,
      state.settings,
      state.dailyRecords,
      applyWeeklyCalendarSyncToState,
      refreshPermissions,
    ]
  );

  /** 预约下个周期（支持 7 / 14 / 21 天，当前周期到期次日自动生效并锁定） */
  const saveNextWeekDraft = useCallback(
    (startMinutes: number, targetDays: number, startDateKey?: string) => {
      const cycleDays = [7, 14, 21].includes(targetDays) ? targetDays : 7;
      const nextRange = startDateKey
        ? getCycleRangeFromStart(startDateKey, cycleDays)
        : getNextCycleRange(scheduleTargetPlan, new Date(), cycleDays);
      const draft: NextWeekDraft = {
        targetWeekId: nextRange.weekId,
        startDate: nextRange.startDate,
        endDate: nextRange.endDate,
        startMinutes,
        endMinutes: calcEndMinutes(startMinutes),
        targetDays: cycleDays,
        savedAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        nextWeekDraft: draft,
      }));
    },
    [scheduleTargetPlan]
  );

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

  /** 收口打卡：完成今日 8 小时进食记录，并在开启同步时自动更新系统日历中本周对应当天日程 */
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
      const existingEventId =
        currentWeekPlan.systemCalendarEventIds?.[todayKey] ??
        (updatedRecord as DailyRecord).systemCalendarEventId;
      const res = await syncDailyRecordToSystemCalendar(
        updatedRecord,
        state.settings.language,
        state.settings.systemCalendarId,
        state.settings.timeFormat,
        existingEventId
      );
      if (res.synced && res.eventId) {
        applyWeeklyCalendarSyncToState(
          currentWeekPlan.weekId,
          res.calendarId,
          { [todayKey]: res.eventId },
          undefined
        );
      }
    }
  }, [
    currentWeekPlan,
    ensureTodayRecord,
    todayKey,
    state.settings,
    applyWeeklyCalendarSyncToState,
  ]);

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

  /** 今日噗噗打卡（每日默认 1 次，支持 +1 / -1 调整） */
  const addPoopCount = useCallback(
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
          poopCount: 0,
        };
        return {
          ...prev,
          dailyRecords: {
            ...prev.dailyRecords,
            [todayKey]: {
              ...base,
              poopCount: Math.max(0, (base.poopCount ?? 0) + delta),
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
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // 状态关键字段变更时，推送最新快照到 iOS / Android 桌面组件
  const waterCupsToday = todayRecord?.waterCups ?? 0;
  const completedToday = !!todayRecord?.completed;
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    syncHomeWidget(currentWeekPlan, todayRecord, liveStatus, state.settings, new Date());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    ready,
    todayKey,
    currentWeekPlan,
    waterCupsToday,
    completedToday,
    liveStatus.phase,
    state.settings.language,
    state.settings.timeFormat,
    state.settings.waterReminder.dailyGoalCups,
  ]);

  // 监听桌面组件「喝水 +1」点击事件，同步回 App 本地状态
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    return subscribeWidgetInteractions(() => {
      addWaterCup(1);
    });
  }, [ready, addWaterCup]);

  // 启动完成及从后台切回前台时，自动核对手机本地相册照片是否仍存在，并刷新桌面组件与续排通知
  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    void verifyStoredMealPhotos(stateRef.current);
    const sub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        void verifyStoredMealPhotos(stateRef.current);
        const snap = stateRef.current;
        const currentNow = new Date();
        const activePlan = findActiveWeeklyPlan(snap.weeklyPlans, currentNow);
        const upcoming = findUpcomingWeeklyPlan(snap.weeklyPlans, currentNow);
        const tk = getDateKey(currentNow);
        const rec = snap.dailyRecords[tk];
        const status = computeLiveWindowStatus(activePlan, rec, currentNow);
        syncHomeWidget(activePlan, rec, status, snap.settings, currentNow);
        void rescheduleAllNotifications(snap.settings, activePlan ?? upcoming);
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

  /** 锁定初始体重（仅允许设置一次，保存后不可再更改） */
  const lockInitialWeight = useCallback((weight: string): boolean => {
    const cleaned = weight.trim();
    if (!cleaned || Number.isNaN(Number(cleaned)) || Number(cleaned) <= 0) return false;
    if (stateRef.current.settings.initialWeightLocked) return false;
    setState((prev) => {
      if (prev.settings.initialWeightLocked) return prev;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          initialWeight: cleaned,
          initialWeightLocked: true,
        },
      };
    });
    return true;
  }, []);

  /** 记录今日体重（每天仅可录入一次，次日自动重新开放） */
  const recordTodayWeight = useCallback(
    (weight: string): boolean => {
      const cleaned = weight.trim();
      if (!cleaned || Number.isNaN(Number(cleaned)) || Number(cleaned) <= 0) return false;
      if (stateRef.current.dailyRecords[todayKey]?.todayWeight) return false;
      setState((prev) => {
        const existing = prev.dailyRecords[todayKey];
        if (existing?.todayWeight) return prev;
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
          poopCount: 0,
        };
        return {
          ...prev,
          dailyRecords: {
            ...prev.dailyRecords,
            [todayKey]: {
              ...base,
              todayWeight: cleaned,
              todayWeightRecordedAt: new Date().toISOString(),
            },
          },
        };
      });
      return true;
    },
    [todayKey, currentWeekId, currentWeekPlan]
  );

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

  const triggerAlarmSync = useCallback(
    async (mode: AlarmSyncMode = 'both', planOverride?: WeeklyPlan): Promise<AlarmSyncResult | null> => {
      const plan = planOverride ?? scheduleTargetPlan;
      if (!plan) return null;
      const res = await syncEndTimeToSystemAlarm(plan, state.settings, state.dailyRecords, mode);
      if (res.success) {
        setState((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            lastAlarmSyncedAt: new Date().toISOString(),
          },
        }));
      }
      if (res.calendarSync?.synced) {
        applyWeeklyCalendarSyncToState(
          plan.weekId,
          res.calendarSync.calendarId,
          res.calendarSync.eventIds,
          res.calendarSync.renewalEventId
        );
      }
      await refreshPermissions();
      return res;
    },
    [
      scheduleTargetPlan,
      state.settings,
      state.dailyRecords,
      applyWeeklyCalendarSyncToState,
      refreshPermissions,
    ]
  );

  /** 将当前（或指定）自定义 7 天周期整周同步到手机系统日历（含第 8 天到期开启提醒） */
  const syncCurrentWeekToSystemCalendar = useCallback(
    async (planOverride?: WeeklyPlan): Promise<boolean> => {
      const plan = planOverride ?? scheduleTargetPlan;
      if (!plan) return false;
      const res = await syncWeeklyPlanToSystemCalendar(
        plan,
        state.dailyRecords,
        state.settings.language,
        state.settings.timeFormat,
        state.settings.systemCalendarId
      );
      if (res.synced) {
        applyWeeklyCalendarSyncToState(
          plan.weekId,
          res.calendarId,
          res.eventIds,
          res.renewalEventId
        );
      }
      await refreshPermissions();
      return res.synced;
    },
    [
      scheduleTargetPlan,
      state.dailyRecords,
      state.settings,
      applyWeeklyCalendarSyncToState,
      refreshPermissions,
    ]
  );

  const syncDayToSystemCalendar = useCallback(
    async (dateKey: string): Promise<boolean> => {
      const rec = state.dailyRecords[dateKey];
      if (!rec) return false;
      const plan = state.weeklyPlans[rec.weekId];
      const existingEventId =
        plan?.systemCalendarEventIds?.[dateKey] ?? rec.systemCalendarEventId;
      const res = await syncDailyRecordToSystemCalendar(
        rec,
        state.settings.language,
        state.settings.systemCalendarId,
        state.settings.timeFormat,
        existingEventId
      );
      if (res.synced && res.eventId) {
        if (plan) {
          applyWeeklyCalendarSyncToState(plan.weekId, res.calendarId, { [dateKey]: res.eventId }, undefined);
        } else {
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
      }
      await refreshPermissions();
      return res.synced;
    },
    [
      state.dailyRecords,
      state.weeklyPlans,
      state.settings,
      applyWeeklyCalendarSyncToState,
      refreshPermissions,
    ]
  );

  const rescheduleAlertsNow = useCallback(async (): Promise<number> => {
    await requestNotificationPermission();
    const count = await rescheduleAllNotifications(state.settings, scheduleTargetPlan);
    await refreshPermissions();
    return count;
  }, [state.settings, scheduleTargetPlan, refreshPermissions]);

  const triggerTestNotification = useCallback(async (): Promise<boolean> => {
    const ok = await sendTestNotification(state.settings);
    await refreshPermissions();
    return ok;
  }, [state.settings, refreshPermissions]);

  const requestSinglePermission = useCallback(
    async (kind: 'notifications' | 'camera' | 'mediaLibrary' | 'calendar'): Promise<boolean> => {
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
    upcomingWeekPlan,
    lastExpiredPlan,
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
    addPoopCount,
    addMealPhoto,
    deleteMealPhoto,
    markMealPhotoMissing,
    updateSettings,
    lockInitialWeight,
    recordTodayWeight,
    updateWaterReminder,
    setLanguage,
    triggerAlarmSync,
    syncCurrentWeekToSystemCalendar,
    syncDayToSystemCalendar,
    rescheduleAlertsNow,
    triggerTestNotification,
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

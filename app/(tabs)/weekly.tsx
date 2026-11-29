import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { countCollectedCertificates } from '@/src/components/CalendarBadges';
import { useApp } from '@/src/context/AppContext';
import { formatTemplate } from '@/src/i18n';
import { Theme } from '@/src/theme';
import {
  addDays,
  calcEndMinutes,
  CYCLE_OPTIONS,
  formatMinutes,
  getCycleDateKeys,
  getCycleDayNumber,
  getCycleRangeFromStart,
  getCycleRemainingDays,
  getDateKey,
  getNextCycleRange,
  getNextWeekInfo,
  getPlanCycleDays,
  getPresetStartOptions,
  getWeekAssessmentStats,
  getWeekdayMon0Index,
  parseDateKey,
} from '@/src/utils/time';

const PRESET_STARTS = getPresetStartOptions();
const TARGET_DAY_OPTIONS = CYCLE_OPTIONS;

export default function WeeklyScreen() {
  const router = useRouter();
  const {
    now,
    state,
    t,
    todayKey,
    currentWeekId,
    currentWeekPlan,
    upcomingWeekPlan,
    lastExpiredPlan,
    lockCurrentWeekPlan,
    saveNextWeekDraft,
    triggerAlarmSync,
    syncCurrentWeekToSystemCalendar,
  } = useApp();

  const timeFormat = state.settings.timeFormat;
  const displayedPlan = currentWeekPlan ?? upcomingWeekPlan;

  const [customStartDate, setCustomStartDate] = useState<string>(todayKey);
  const [selectedStart, setSelectedStart] = useState<number>(10 * 60); // 默认 10:00-18:00
  const [selectedTargetDays, setSelectedTargetDays] = useState<number>(7);

  const customRange = useMemo(
    () => getCycleRangeFromStart(customStartDate, selectedTargetDays),
    [customStartDate, selectedTargetDays]
  );
  const nextMondayKey = useMemo(() => getNextWeekInfo(now).mondayKey, [now]);
  const tomorrowKey = useMemo(() => getDateKey(addDays(now, 1)), [now]);

  const [nextStart, setNextStart] = useState<number>(
    state.nextWeekDraft?.startMinutes ?? displayedPlan?.startMinutes ?? 10 * 60
  );
  const [nextTargetDays, setNextTargetDays] = useState<number>(
    state.nextWeekDraft?.targetDays ??
      (displayedPlan ? getPlanCycleDays(displayedPlan) : 7)
  );
  const nextCycleRange = useMemo(
    () => getNextCycleRange(displayedPlan, now, nextTargetDays),
    [displayedPlan, now, nextTargetDays]
  );
  const [nextSavedMsg, setNextSavedMsg] = useState<string | null>(null);
  const [calSyncHint, setCalSyncHint] = useState<string | null>(null);

  const activeCycleDateKeys = useMemo(
    () =>
      displayedPlan
        ? getCycleDateKeys(displayedPlan.weekStartDate, getPlanCycleDays(displayedPlan))
        : customRange.dateKeys,
    [displayedPlan, customRange.dateKeys]
  );

  const currentStats = useMemo(
    () =>
      getWeekAssessmentStats(
        displayedPlan?.weekId ?? currentWeekId,
        displayedPlan,
        state.dailyRecords
      ),
    [displayedPlan, currentWeekId, state.dailyRecords]
  );

  const historyWeeks = useMemo(() => {
    const activeId = displayedPlan?.weekId;
    return Object.values(state.weeklyPlans)
      .filter((p) => p.weekId !== activeId)
      .sort((a, b) => (a.weekStartDate < b.weekStartDate ? 1 : -1));
  }, [state.weeklyPlans, displayedPlan]);

  const shiftStartDate = (deltaDays: number) => {
    const next = addDays(parseDateKey(customStartDate), deltaDays);
    setCustomStartDate(getDateKey(next));
  };

  const executeLock = async () => {
    const createdPlan = await lockCurrentWeekPlan(selectedStart, selectedTargetDays, customStartDate);
    if (createdPlan && state.settings.alarmSyncEnabled && Platform.OS !== 'web') {
      await triggerAlarmSync('both', createdPlan);
    }
  };

  const handleLockConfirm = () => {
    if (Platform.OS === 'web') {
      void executeLock();
      return;
    }
    const msg = formatTemplate(t.weekly.lockConfirmMessage, {
      startDate: customRange.startDate,
      endDate: customRange.endDate,
    });
    Alert.alert(t.weekly.lockConfirmTitle, msg, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.confirm,
        style: 'destructive',
        onPress: () => {
          void executeLock();
        },
      },
    ]);
  };

  const handleSaveNextWeek = () => {
    saveNextWeekDraft(nextStart, nextTargetDays, nextCycleRange.startDate);
    setNextSavedMsg(
      `${t.weekly.nextWeekSaved}: ${nextCycleRange.startDate} ~ ${nextCycleRange.endDate} · ${formatMinutes(
        nextStart,
        timeFormat
      )} – ${formatMinutes(calcEndMinutes(nextStart), timeFormat)}`
    );
  };

  const handleSyncWeekCalendar = async () => {
    const ok = await syncCurrentWeekToSystemCalendar(displayedPlan);
    setCalSyncHint(ok ? t.today.calendarSyncedToast : t.common.denied);
    setTimeout(() => setCalSyncHint(null), 3200);
  };

  const dayNumber = currentWeekPlan ? getCycleDayNumber(currentWeekPlan, now) : 0;
  const cycleTotal = currentWeekPlan ? getPlanCycleDays(currentWeekPlan) : 7;
  const remainingDays = currentWeekPlan ? getCycleRemainingDays(currentWeekPlan, now) : 0;
  const expiredCycleCertificates = useMemo(
    () =>
      lastExpiredPlan
        ? countCollectedCertificates(
            state.dailyRecords,
            todayKey,
            state.settings.waterReminder.dailyGoalCups,
            lastExpiredPlan
          )
        : 0,
    [state.dailyRecords, todayKey, state.settings.waterReminder.dailyGoalCups, lastExpiredPlan]
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* 上一周期已到期提醒横幅（展示本周期收集的奖状数并提醒截图/保存相册） */}
      {!displayedPlan && lastExpiredPlan ? (
        <View style={styles.expiredBanner}>
          <Text style={styles.expiredTitle}>
            🏆{' '}
            {formatTemplate(t.calendar.cycleEndedCertTitle, {
              count: expiredCycleCertificates,
            })}
          </Text>
          <Text style={styles.expiredDesc}>
            {formatTemplate(t.calendar.cycleEndedCertDesc, {
              startDate: lastExpiredPlan.weekStartDate,
              endDate: lastExpiredPlan.weekEndDate,
            })}
          </Text>
          <Pressable
            style={styles.syncWeekBtn}
            onPress={() => router.push('/(tabs)/calendar')}
          >
            <Text style={styles.syncWeekBtnText}>📸 {t.calendar.saveCalendarBtn}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* 当前周期头卡片 */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Text style={styles.weekTag}>
            {t.weekly.currentWeekTag}
            {currentWeekPlan
              ? ` · ${formatTemplate(t.weekly.cycleDayProgress, { day: dayNumber, total: cycleTotal })}`
              : ''}
          </Text>
          <View style={[styles.badge, displayedPlan ? styles.badgeLocked : styles.badgeOpen]}>
            <Text
              style={[
                styles.badgeText,
                displayedPlan ? styles.badgeTextLocked : styles.badgeTextOpen,
              ]}
            >
              {displayedPlan
                ? currentWeekPlan
                  ? `🔒 ${formatTemplate(t.weekly.cycleRemainingTag, { days: remainingDays })}`
                  : `🔒 ${t.common.locked}`
                : `🔓 ${t.common.unlocked}`}
            </Text>
          </View>
        </View>
        <Text style={styles.dateRange}>
          {displayedPlan
            ? `${displayedPlan.weekStartDate} ~ ${displayedPlan.weekEndDate}`
            : `${customRange.startDate} ~ ${customRange.endDate}`}
        </Text>

        {displayedPlan ? (
          <View style={styles.lockedWindowBox}>
            <Text style={styles.lockedRangeBig}>
              {formatMinutes(displayedPlan.startMinutes, timeFormat)} –{' '}
              {formatMinutes(displayedPlan.endMinutes, timeFormat)}
            </Text>
            <Text style={styles.lockedBannerTitle}>🔒 {t.weekly.lockedBannerTitle}</Text>
          </View>
        ) : null}
      </View>

      {/* 未锁定：选择起始日期、目标天数与开吃时间 */}
      {!displayedPlan ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>📆 {t.weekly.chooseStartDateTitle}</Text>

          <View style={styles.dateStepperRow}>
            <Pressable style={styles.stepBtn} onPress={() => shiftStartDate(-1)}>
              <Text style={styles.stepBtnText}>‹</Text>
            </Pressable>
            <View style={styles.dateDisplayBox}>
              <Text style={styles.dateDisplayMain}>
                {customRange.startDate} ({t.weekdaysShort[getWeekdayMon0Index(customRange.startDate)]})
              </Text>
              <Text style={styles.dateDisplaySub}>
                → {customRange.endDate} ({t.weekdaysShort[getWeekdayMon0Index(customRange.endDate)]})
              </Text>
            </View>
            <Pressable style={styles.stepBtn} onPress={() => shiftStartDate(1)}>
              <Text style={styles.stepBtnText}>›</Text>
            </Pressable>
          </View>

          <View style={styles.quickDateRow}>
            <Pressable
              style={[styles.quickDateChip, customStartDate === todayKey && styles.quickDateActive]}
              onPress={() => setCustomStartDate(todayKey)}
            >
              <Text
                style={[
                  styles.quickDateText,
                  customStartDate === todayKey && styles.quickDateTextActive,
                ]}
              >
                {t.weekly.startTodayBtn}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.quickDateChip,
                customStartDate === tomorrowKey && styles.quickDateActive,
              ]}
              onPress={() => setCustomStartDate(tomorrowKey)}
            >
              <Text
                style={[
                  styles.quickDateText,
                  customStartDate === tomorrowKey && styles.quickDateTextActive,
                ]}
              >
                {t.weekly.startTomorrowBtn}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.quickDateChip,
                customStartDate === nextMondayKey && styles.quickDateActive,
              ]}
              onPress={() => setCustomStartDate(nextMondayKey)}
            >
              <Text
                style={[
                  styles.quickDateText,
                  customStartDate === nextMondayKey && styles.quickDateTextActive,
                ]}
              >
                {t.weekly.startMondayBtn}
              </Text>
            </Pressable>
          </View>

          <Text style={[styles.sectionTitle, { marginTop: 6 }]}>{t.weekly.targetDaysTitle}</Text>
          <View style={styles.targetRow}>
            {TARGET_DAY_OPTIONS.map((days) => {
              const active = days === selectedTargetDays;
              return (
                <Pressable
                  key={days}
                  style={[styles.targetChip, active && styles.targetChipActive]}
                  onPress={() => setSelectedTargetDays(days)}
                >
                  <Text style={[styles.targetText, active && styles.targetTextActive]}>
                    {days} {t.common.daysUnit}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.sectionTitle, { marginTop: 6 }]}>{t.weekly.chooseStartTitle}</Text>

          <View style={styles.previewBox}>
            <Text style={styles.previewTime}>
              {formatMinutes(selectedStart, timeFormat)} →{' '}
              {formatMinutes(calcEndMinutes(selectedStart), timeFormat)}
            </Text>
            <Text style={styles.previewSub}>
              8 {t.common.hoursUnit} / 16 {t.common.hoursUnit}
            </Text>
          </View>

          <View style={styles.gridOptions}>
            {PRESET_STARTS.map((min) => {
              const active = min === selectedStart;
              return (
                <Pressable
                  key={min}
                  style={[styles.timeChip, active && styles.timeChipActive]}
                  onPress={() => setSelectedStart(min)}
                >
                  <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                    {formatMinutes(min, timeFormat)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable style={styles.lockBtn} onPress={handleLockConfirm}>
            <Text style={styles.lockBtnText}>🔒 {t.weekly.lockNowBtn}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {/* 已锁定：进度卡片 */}
          <View style={styles.card}>
            <View style={styles.progressHeader}>
              <Text style={styles.sectionTitle}>{t.weekly.progressTitle}</Text>
              <View
                style={[
                  styles.badge,
                  currentStats.passed ? styles.badgeLocked : styles.badgeOpen,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    currentStats.passed ? styles.badgeTextLocked : styles.badgeTextOpen,
                  ]}
                >
                  {currentStats.passed
                    ? `🏆 ${t.weekly.passedBadge}`
                    : `${currentStats.completedDays}/${currentStats.targetDays} ${t.common.daysUnit}`}
                </Text>
              </View>
            </View>

            <View style={styles.weekDotsRow}>
              {activeCycleDateKeys.map((dk, idx) => {
                const rec = state.dailyRecords[dk];
                const done = !!rec?.completed;
                const partial = !done && !!rec && (rec.meals.length > 0 || !!rec.actualStartAt);
                const weekdayText = t.weekdaysShort[getWeekdayMon0Index(dk)];
                return (
                  <View key={dk} style={styles.dayCol}>
                    {idx < 7 ? <Text style={styles.weekdayLabel}>{weekdayText}</Text> : null}
                    <View
                      style={[
                        styles.dayDot,
                        done && styles.dayDotDone,
                        partial && styles.dayDotPartial,
                        dk === todayKey && styles.dayDotToday,
                      ]}
                    >
                      <Text style={[styles.dayDotText, (done || partial) && { color: '#FFF' }]}>
                        {done ? '✓' : dk.slice(-2)}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={styles.miniStatsRow}>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>{currentStats.totalMeals}</Text>
                <Text style={styles.miniStatLabel}>{t.weekly.mealsCount}</Text>
              </View>
              <View style={styles.miniStat}>
                <Text style={styles.miniStatVal}>
                  {currentStats.totalWaterCups} {t.common.cupsUnit}
                </Text>
                <Text style={styles.miniStatLabel}>{t.weekly.waterCount}</Text>
              </View>
            </View>

            <Pressable style={styles.syncWeekBtn} onPress={handleSyncWeekCalendar}>
              <Text style={styles.syncWeekBtnText}>📅 {t.today.syncCalendarBtn}</Text>
            </Pressable>
            {calSyncHint ? <Text style={styles.savedInline}>{calSyncHint}</Text> : null}
          </View>

          {/* 预约下个周期 */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>📆 {t.weekly.nextWeekTitle}</Text>
            <Text style={styles.sectionSub}>
              {nextCycleRange.startDate} ~ {nextCycleRange.endDate}
            </Text>

            <View style={styles.previewBox}>
              <Text style={styles.previewTime}>
                {formatMinutes(nextStart, timeFormat)} →{' '}
                {formatMinutes(calcEndMinutes(nextStart), timeFormat)}
              </Text>
              {state.nextWeekDraft ? (
                <Text style={styles.savedDraftTag}>
                  ✅ {t.weekly.nextWeekSaved}:{' '}
                  {state.nextWeekDraft.startDate
                    ? `${state.nextWeekDraft.startDate} ~ ${state.nextWeekDraft.endDate} · `
                    : ''}
                  {formatMinutes(state.nextWeekDraft.startMinutes, timeFormat)} –{' '}
                  {formatMinutes(state.nextWeekDraft.endMinutes, timeFormat)}
                </Text>
              ) : null}
            </View>

            <View style={styles.gridOptions}>
              {PRESET_STARTS.map((min) => {
                const active = min === nextStart;
                return (
                  <Pressable
                    key={min}
                    style={[styles.timeChip, active && styles.timeChipActive]}
                    onPress={() => setNextStart(min)}
                  >
                    <Text style={[styles.timeChipText, active && styles.timeChipTextActive]}>
                      {formatMinutes(min, timeFormat)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sectionTitle}>{t.weekly.targetDaysTitle}</Text>
            <View style={styles.targetRow}>
              {TARGET_DAY_OPTIONS.map((days) => {
                const active = days === nextTargetDays;
                return (
                  <Pressable
                    key={days}
                    style={[styles.targetChip, active && styles.targetChipActive]}
                    onPress={() => setNextTargetDays(days)}
                  >
                    <Text style={[styles.targetText, active && styles.targetTextActive]}>
                      {days} {t.common.daysUnit}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable style={styles.nextBtn} onPress={handleSaveNextWeek}>
              <Text style={styles.lockBtnText}>{t.weekly.saveNextWeekBtn}</Text>
            </Pressable>
            {nextSavedMsg ? <Text style={styles.savedInline}>{nextSavedMsg}</Text> : null}
          </View>
        </>
      )}

      {/* 历史周考核成绩单 */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>📋 {t.weekly.historyTitle}</Text>
        {historyWeeks.length === 0 ? (
          <Text style={styles.emptyHistory}>{t.weekly.emptyHistory}</Text>
        ) : (
          historyWeeks.map((plan) => {
            const st = getWeekAssessmentStats(plan.weekId, plan, state.dailyRecords);
            return (
              <View key={plan.weekId} style={styles.historyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyWeekId}>
                    {plan.weekStartDate} ~ {plan.weekEndDate}
                  </Text>
                  <Text style={styles.historySub}>
                    {formatMinutes(plan.startMinutes, timeFormat)} –{' '}
                    {formatMinutes(plan.endMinutes, timeFormat)} · {t.weekly.mealsCount}:{' '}
                    {st.totalMeals}
                  </Text>
                </View>
                <View style={[styles.badge, st.passed ? styles.badgeLocked : styles.badgeFail]}>
                  <Text
                    style={[
                      styles.badgeText,
                      st.passed ? styles.badgeTextLocked : styles.badgeTextFail,
                    ]}
                  >
                    {st.completedDays}/{st.targetDays} {t.common.daysUnit}
                  </Text>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Theme.bg,
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  expiredBanner: {
    backgroundColor: Theme.warningLight,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#D4D4D8',
    gap: 4,
  },
  expiredTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.text,
  },
  expiredDesc: {
    fontSize: 12,
    color: Theme.textSecondary,
    lineHeight: 18,
  },
  heroCard: {
    backgroundColor: '#000000',
    borderRadius: 20,
    padding: 18,
    gap: 8,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  weekTag: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  dateRange: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeLocked: {
    backgroundColor: Theme.successLight,
  },
  badgeOpen: {
    backgroundColor: Theme.warningLight,
  },
  badgeFail: {
    backgroundColor: Theme.dangerLight,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  badgeTextLocked: {
    color: Theme.success,
  },
  badgeTextOpen: {
    color: Theme.warning,
  },
  badgeTextFail: {
    color: Theme.danger,
  },
  lockedWindowBox: {
    marginTop: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  lockedRangeBig: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 1,
  },
  lockedBannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  lockedBannerDesc: {
    color: '#CBD5E1',
    fontSize: 12,
    lineHeight: 18,
  },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Theme.text,
  },
  sectionSub: {
    fontSize: 12,
    color: Theme.textSecondary,
    lineHeight: 18,
  },
  dateStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 42,
    height: 46,
    borderRadius: 12,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 24,
    fontWeight: '700',
    color: Theme.text,
    lineHeight: 26,
  },
  dateDisplayBox: {
    flex: 1,
    backgroundColor: Theme.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Theme.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  dateDisplayMain: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.text,
  },
  dateDisplaySub: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textSecondary,
    marginTop: 2,
  },
  quickDateRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickDateChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  quickDateActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  quickDateText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.text,
  },
  quickDateTextActive: {
    color: '#FFFFFF',
  },
  previewBox: {
    backgroundColor: Theme.cardSoft,
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 4,
  },
  previewTime: {
    fontSize: 22,
    fontWeight: '700',
    color: Theme.primaryDark,
  },
  previewSub: {
    fontSize: 12,
    color: Theme.textSecondary,
    fontWeight: '600',
  },
  savedDraftTag: {
    fontSize: 12,
    color: Theme.success,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  gridOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timeChip: {
    width: '23%',
    minWidth: 74,
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  timeChipActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  timeChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.text,
  },
  timeChipTextActive: {
    color: '#FFFFFF',
  },
  targetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  targetChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  targetChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  targetText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.text,
  },
  targetTextActive: {
    color: '#FFFFFF',
  },
  lockBtn: {
    backgroundColor: Theme.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  nextBtn: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  lockBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  syncWeekBtn: {
    backgroundColor: Theme.primaryLight,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  syncWeekBtnText: {
    color: Theme.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
  savedInline: {
    fontSize: 12,
    color: Theme.success,
    fontWeight: '700',
    textAlign: 'center',
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  weekDotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: 6,
    rowGap: 8,
  },
  dayCol: {
    width: '14.28%',
    alignItems: 'center',
    gap: 6,
  },
  weekdayLabel: {
    fontSize: 12,
    color: Theme.textMuted,
    fontWeight: '600',
  },
  dayDot: {
    width: '82%',
    maxWidth: 38,
    aspectRatio: 1,
    borderRadius: 12,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDotToday: {
    borderWidth: 2,
    borderColor: Theme.primary,
  },
  dayDotDone: {
    backgroundColor: Theme.success,
    borderColor: Theme.success,
  },
  dayDotPartial: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  dayDotText: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.textSecondary,
  },
  miniStatsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  miniStat: {
    flex: 1,
    backgroundColor: Theme.bg,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  miniStatVal: {
    fontSize: 18,
    fontWeight: '600',
    color: Theme.text,
  },
  miniStatLabel: {
    fontSize: 12,
    color: Theme.textMuted,
    marginTop: 2,
  },
  emptyHistory: {
    fontSize: 13,
    color: Theme.textMuted,
    textAlign: 'center',
    paddingVertical: 14,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Theme.bg,
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  historyWeekId: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.text,
  },
  historySub: {
    fontSize: 12,
    color: Theme.textSecondary,
    marginTop: 2,
  },
});

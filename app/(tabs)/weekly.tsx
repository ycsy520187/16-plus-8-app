import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useApp } from '@/src/context/AppContext';
import { Theme } from '@/src/theme';
import {
  calcEndMinutes,
  formatMinutes,
  getCurrentWeekRange,
  getNextWeekInfo,
  getPresetStartOptions,
  getWeekAssessmentStats,
} from '@/src/utils/time';

const PRESET_STARTS = getPresetStartOptions();
const TARGET_DAY_OPTIONS = [4, 5, 6, 7];

export default function WeeklyScreen() {
  const {
    now,
    state,
    t,
    currentWeekId,
    currentWeekPlan,
    lockCurrentWeekPlan,
    saveNextWeekDraft,
    triggerAlarmSync,
  } = useApp();

  const timeFormat = state.settings.timeFormat;
  const currentRange = useMemo(() => getCurrentWeekRange(now), [now]);
  const nextWeekInfo = useMemo(() => getNextWeekInfo(now), [now]);

  const [selectedStart, setSelectedStart] = useState<number>(10 * 60); // 默认 10:00-18:00
  const [selectedTargetDays, setSelectedTargetDays] = useState<number>(5);

  const [nextStart, setNextStart] = useState<number>(
    state.nextWeekDraft?.startMinutes ?? currentWeekPlan?.startMinutes ?? 10 * 60
  );
  const [nextTargetDays, setNextTargetDays] = useState<number>(
    state.nextWeekDraft?.targetDays ?? currentWeekPlan?.targetDays ?? 5
  );
  const [nextSavedMsg, setNextSavedMsg] = useState<string | null>(null);

  const currentStats = useMemo(
    () => getWeekAssessmentStats(currentWeekId, currentWeekPlan, state.dailyRecords),
    [currentWeekId, currentWeekPlan, state.dailyRecords]
  );

  const historyWeeks = useMemo(() => {
    return Object.values(state.weeklyPlans)
      .filter((p) => p.weekId !== currentWeekId)
      .sort((a, b) => (a.weekId < b.weekId ? 1 : -1));
  }, [state.weeklyPlans, currentWeekId]);

  const executeLock = async () => {
    const ok = await lockCurrentWeekPlan(selectedStart, selectedTargetDays);
    if (ok && state.settings.alarmSyncEnabled && Platform.OS !== 'web') {
      await triggerAlarmSync();
    }
  };

  const handleLockConfirm = () => {
    if (Platform.OS === 'web') {
      void executeLock();
      return;
    }
    Alert.alert(t.weekly.lockConfirmTitle, t.weekly.lockConfirmMessage, [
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
    saveNextWeekDraft(nextStart, nextTargetDays);
    setNextSavedMsg(
      `${t.weekly.nextWeekSaved}: ${formatMinutes(nextStart, timeFormat)} – ${formatMinutes(
        calcEndMinutes(nextStart),
        timeFormat
      )}`
    );
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* 本周考核周期头卡片 */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <Text style={styles.weekTag}>
            {t.weekly.currentWeekTag} · {currentRange.weekId}
          </Text>
          <View style={[styles.badge, currentWeekPlan ? styles.badgeLocked : styles.badgeOpen]}>
            <Text
              style={[
                styles.badgeText,
                currentWeekPlan ? styles.badgeTextLocked : styles.badgeTextOpen,
              ]}
            >
              {currentWeekPlan ? `🔒 ${t.common.locked}` : `🔓 ${t.common.unlocked}`}
            </Text>
          </View>
        </View>
        <Text style={styles.dateRange}>
          {currentRange.startDate} ~ {currentRange.endDate}
        </Text>

        {currentWeekPlan ? (
          <View style={styles.lockedWindowBox}>
            <Text style={styles.lockedRangeBig}>
              {formatMinutes(currentWeekPlan.startMinutes, timeFormat)} –{' '}
              {formatMinutes(currentWeekPlan.endMinutes, timeFormat)}
            </Text>
            <Text style={styles.lockedBannerTitle}>🔒 {t.weekly.lockedBannerTitle}</Text>
            <Text style={styles.lockedBannerDesc}>{t.weekly.lockedBannerDesc}</Text>
          </View>
        ) : null}
      </View>

      {/* 未锁定：选择本周时间并锁定 */}
      {!currentWeekPlan ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{t.weekly.chooseStartTitle}</Text>
          <Text style={styles.sectionSub}>{t.weekly.autoEndHint}</Text>

          <View style={styles.previewBox}>
            <Text style={styles.previewTime}>
              {formatMinutes(selectedStart, timeFormat)} →{' '}
              {formatMinutes(calcEndMinutes(selectedStart), timeFormat)}
            </Text>
            <Text style={styles.previewSub}>8 {t.common.hoursUnit} / 16 {t.common.hoursUnit}</Text>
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

          <Text style={[styles.sectionTitle, { marginTop: 8 }]}>{t.weekly.targetDaysTitle}</Text>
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

          <Pressable style={styles.lockBtn} onPress={handleLockConfirm}>
            <Text style={styles.lockBtnText}>🔒 {t.weekly.lockNowBtn}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {/* 已锁定：本周 7 天进度考核卡 */}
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
              {currentRange.dateKeys.map((dk, idx) => {
                const rec = state.dailyRecords[dk];
                const done = !!rec?.completed;
                const partial = !done && !!rec && (rec.meals.length > 0 || !!rec.actualStartAt);
                return (
                  <View key={dk} style={styles.dayCol}>
                    <Text style={styles.weekdayLabel}>{t.weekdaysShort[idx]}</Text>
                    <View
                      style={[
                        styles.dayDot,
                        done && styles.dayDotDone,
                        partial && styles.dayDotPartial,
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
          </View>

          {/* 预约下周时间卡片 */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>
              📆 {t.weekly.nextWeekTitle} ({nextWeekInfo.weekId})
            </Text>
            <Text style={styles.sectionSub}>
              {nextWeekInfo.mondayKey} ~ {nextWeekInfo.sundayKey} · {t.weekly.nextWeekDesc}
            </Text>

            <View style={styles.previewBox}>
              <Text style={styles.previewTime}>
                {formatMinutes(nextStart, timeFormat)} →{' '}
                {formatMinutes(calcEndMinutes(nextStart), timeFormat)}
              </Text>
              {state.nextWeekDraft ? (
                <Text style={styles.savedDraftTag}>
                  ✅ {t.weekly.nextWeekSaved}:{' '}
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
                    {plan.weekId} ({plan.weekStartDate} ~ {plan.weekEndDate})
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
  },
  weekTag: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '900',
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
    fontWeight: '800',
    color: Theme.text,
  },
  sectionSub: {
    fontSize: 12,
    color: Theme.textSecondary,
    lineHeight: 18,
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
    fontWeight: '900',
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
    fontWeight: '800',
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
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  dayCol: {
    flex: 1,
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
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
    color: Theme.text,
  },
  historySub: {
    fontSize: 12,
    color: Theme.textSecondary,
    marginTop: 2,
  },
});

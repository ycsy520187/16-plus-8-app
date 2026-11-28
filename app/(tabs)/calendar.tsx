import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MonthCalendar } from '@/src/components/MonthCalendar';
import { useApp } from '@/src/context/AppContext';
import { formatTemplate } from '@/src/i18n';
import { Theme } from '@/src/theme';
import {
  calculateCurrentStreak,
  calculateTotalCompletedDays,
  formatFullTimestamp,
  formatIsoTime,
  formatMinutes,
} from '@/src/utils/time';

export default function CalendarScreen() {
  const {
    now,
    state,
    t,
    todayKey,
    currentWeekPlan,
    upcomingWeekPlan,
    syncCurrentWeekToSystemCalendar,
    markMealPhotoMissing,
  } = useApp();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [syncHint, setSyncHint] = useState<string | null>(null);

  const timeFormat = state.settings.timeFormat;
  const activeOrUpcomingPlan = currentWeekPlan ?? upcomingWeekPlan;

  const totalDays = useMemo(
    () => calculateTotalCompletedDays(state.dailyRecords),
    [state.dailyRecords]
  );
  const streak = useMemo(
    () => calculateCurrentStreak(state.dailyRecords, now),
    [state.dailyRecords, now]
  );
  const monthPrefix = `${viewYear}-${String(viewMonth0 + 1).padStart(2, '0')}`;
  const thisMonthCompleted = useMemo(
    () =>
      Object.values(state.dailyRecords).filter(
        (r) => r.completed && r.date.startsWith(monthPrefix)
      ).length,
    [state.dailyRecords, monthPrefix]
  );

  const selectedRecord = state.dailyRecords[selectedDate];

  const handlePrevMonth = () => {
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const handleSyncWeek = async () => {
    if (!activeOrUpcomingPlan) {
      setSyncHint(t.today.needWeeklyPlanTitle);
      setTimeout(() => setSyncHint(null), 3000);
      return;
    }
    const ok = await syncCurrentWeekToSystemCalendar(activeOrUpcomingPlan);
    setSyncHint(ok ? t.today.calendarSyncedToast : t.common.denied);
    setTimeout(() => setSyncHint(null), 3200);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* 三大核心天数统计 */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statVal}>{totalDays}</Text>
          <Text style={styles.statLabel}>{t.calendar.totalDays}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: Theme.primary }]}>{streak}</Text>
          <Text style={styles.statLabel}>{t.calendar.currentStreak}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statVal, { color: Theme.success }]}>{thisMonthCompleted}</Text>
          <Text style={styles.statLabel}>{t.calendar.thisMonth}</Text>
        </View>
      </View>

      {/* 月历视图 */}
      <MonthCalendar
        year={viewYear}
        monthIndex0={viewMonth0}
        selectedDate={selectedDate}
        todayKey={todayKey}
        weekdaysShort={t.weekdaysShort}
        dailyRecords={state.dailyRecords}
        onSelectDate={setSelectedDate}
        onPrevMonth={handlePrevMonth}
        onNextMonth={handleNextMonth}
      />

      {/* 整周 7 天同步至系统日历入口 */}
      {activeOrUpcomingPlan ? (
        <View style={styles.weekSyncCard}>
          <Text style={styles.weekSyncMeta}>
            📆 {activeOrUpcomingPlan.weekStartDate} ~ {activeOrUpcomingPlan.weekEndDate} ·{' '}
            {formatMinutes(activeOrUpcomingPlan.startMinutes, timeFormat)} –{' '}
            {formatMinutes(activeOrUpcomingPlan.endMinutes, timeFormat)}
          </Text>
          <Pressable style={styles.syncBtn} onPress={handleSyncWeek}>
            <Text style={styles.syncBtnText}>📅 {t.calendar.syncSystemCalendarBtn}</Text>
          </Pressable>
          {syncHint ? <Text style={styles.syncHint}>{syncHint}</Text> : null}
        </View>
      ) : null}

      {/* 选中日期详情 */}
      <View style={styles.detailCard}>
        <View style={styles.detailHeader}>
          <Text style={styles.detailTitle}>
            {t.calendar.selectedDayTitle} · {selectedDate}
          </Text>
          {selectedRecord ? (
            <View
              style={[
                styles.statusBadge,
                selectedRecord.completed ? styles.statusOk : styles.statusPending,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  selectedRecord.completed ? styles.statusTextOk : styles.statusTextPending,
                ]}
              >
                {selectedRecord.completed
                  ? t.calendar.statusCompleted
                  : t.calendar.statusIncomplete}
              </Text>
            </View>
          ) : null}
        </View>

        {!selectedRecord ? (
          <Text style={styles.noRecord}>{t.calendar.noRecordOnDay}</Text>
        ) : (
          <>
            <View style={styles.infoGrid}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t.calendar.windowRange}</Text>
                <Text style={styles.infoValue}>
                  {formatMinutes(selectedRecord.plannedStartMinutes, timeFormat)} –{' '}
                  {formatMinutes(selectedRecord.plannedEndMinutes, timeFormat)}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t.calendar.actualRange}</Text>
                <Text style={styles.infoValue}>
                  {selectedRecord.actualStartAt
                    ? formatIsoTime(selectedRecord.actualStartAt, timeFormat)
                    : '--:--'}{' '}
                  –{' '}
                  {selectedRecord.actualEndAt
                    ? formatIsoTime(selectedRecord.actualEndAt, timeFormat)
                    : '--:--'}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t.calendar.waterLabel}</Text>
                <Text style={styles.infoValue}>
                  💧 {selectedRecord.waterCups} {t.common.cupsUnit}
                </Text>
              </View>
            </View>

            {selectedRecord.meals.length > 0 ? (
              <View style={styles.photosSection}>
                <Text style={styles.photosTitle}>
                  📸 {t.calendar.mealsLabel} ({selectedRecord.meals.length})
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.gallery}>
                  {selectedRecord.meals.map((m) => {
                    const fullTime = formatFullTimestamp(m.takenAt, timeFormat);
                    if (m.deleted) {
                      return (
                        <View key={m.id} style={styles.deletedPhotoCard}>
                          <Text style={styles.deletedPhotoIcon}>🗑️</Text>
                          <Text style={styles.deletedPhotoText}>
                            {formatTemplate(t.today.photoDeletedNotice, { time: fullTime })}
                          </Text>
                        </View>
                      );
                    }
                    return (
                      <View key={m.id} style={styles.photoCard}>
                        <View style={styles.photoWrap}>
                          <Image
                            source={{ uri: m.localUri }}
                            style={styles.photoImg}
                            onError={() => markMealPhotoMissing(selectedDate, m.id)}
                          />
                          <View style={styles.miniStamp}>
                            <Text style={styles.miniStampText}>
                              {formatIsoTime(m.takenAt, timeFormat)}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.photoTime} numberOfLines={1}>
                          {fullTime}
                        </Text>
                        {m.note ? (
                          <Text style={styles.photoNote} numberOfLines={1}>
                            {m.note}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </>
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
  statsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    backgroundColor: Theme.card,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.border,
  },
  statVal: {
    fontSize: 24,
    fontWeight: '900',
    color: Theme.text,
  },
  statLabel: {
    fontSize: 12,
    color: Theme.textSecondary,
    marginTop: 4,
    fontWeight: '600',
  },
  weekSyncCard: {
    backgroundColor: Theme.card,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 8,
  },
  weekSyncMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textSecondary,
    textAlign: 'center',
  },
  detailCard: {
    backgroundColor: Theme.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  detailTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Theme.text,
    flex: 1,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusOk: {
    backgroundColor: Theme.successLight,
  },
  statusPending: {
    backgroundColor: Theme.warningLight,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusTextOk: {
    color: Theme.success,
  },
  statusTextPending: {
    color: Theme.warning,
  },
  noRecord: {
    fontSize: 13,
    color: Theme.textMuted,
    textAlign: 'center',
    paddingVertical: 16,
  },
  infoGrid: {
    backgroundColor: Theme.bg,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: {
    fontSize: 13,
    color: Theme.textSecondary,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.text,
  },
  syncBtn: {
    backgroundColor: Theme.primaryLight,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  syncBtnText: {
    color: Theme.primaryDark,
    fontSize: 13,
    fontWeight: '800',
  },
  syncHint: {
    fontSize: 12,
    color: Theme.success,
    textAlign: 'center',
    fontWeight: '600',
  },
  photosSection: {
    gap: 8,
  },
  photosTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.text,
  },
  gallery: {
    flexDirection: 'row',
  },
  photoCard: {
    width: 146,
    marginRight: 10,
    gap: 4,
  },
  photoWrap: {
    position: 'relative',
    width: 146,
    height: 118,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E4E4E7',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  miniStamp: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(0,0,0,0.75)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  miniStampText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  deletedPhotoCard: {
    width: 160,
    height: 118,
    marginRight: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#A1A1AA',
    backgroundColor: Theme.bg,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  deletedPhotoIcon: {
    fontSize: 20,
  },
  deletedPhotoText: {
    fontSize: 11,
    color: Theme.textSecondary,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 16,
  },
  photoTime: {
    fontSize: 11,
    fontWeight: '700',
    color: Theme.text,
  },
  photoNote: {
    fontSize: 11,
    color: Theme.textSecondary,
  },
});

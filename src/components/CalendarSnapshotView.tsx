import React, { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  CertificateMiniIcon,
  countCollectedCertificates,
  getDayBadgeState,
  LittleRedFlowerIcon,
  RedScarfRibbonCorner,
} from '@/src/components/CalendarBadges';
import { MonthCalendar } from '@/src/components/MonthCalendar';
import { formatTemplate, type TranslationDict } from '@/src/i18n';
import { Theme } from '@/src/theme';
import type { DailyRecord, TimeFormat, WeeklyPlan } from '@/src/types';
import { getChinaHoliday, getNextChinaHoliday } from '@/src/utils/holidays';
import {
  calculateCurrentStreak,
  calculateTotalCompletedDays,
  formatFullTimestamp,
  formatIsoTime,
  formatMinutes,
} from '@/src/utils/time';

export interface CalendarSnapshotViewProps {
  now: Date;
  todayKey: string;
  viewYear: number;
  viewMonth0: number;
  selectedDate: string;
  timeFormat: TimeFormat;
  waterGoal: number;
  dailyRecords: Record<string, DailyRecord>;
  activeOrUpcomingPlan?: WeeklyPlan;
  lastExpiredPlan?: WeeklyPlan;
  t: TranslationDict;
  isSnapshotMode?: boolean;
  syncHint?: string | null;
  saveHint?: string | null;
  onSelectDate?: (dateKey: string) => void;
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  onJumpToHoliday?: (dateKey: string) => void;
  onSyncWeek?: () => void;
  onSaveCalendarImage?: () => void;
  onOpenCertificate?: (dateKey: string, isPast: boolean) => void;
  onMarkMealPhotoMissing?: (dateKey: string, mealId: string) => void;
}

/**
 * 完整日历页面视图（同时供日历 Tab 展示与保存今日体重时整页截图存档复用）
 */
export function CalendarSnapshotView({
  now,
  todayKey,
  viewYear,
  viewMonth0,
  selectedDate,
  timeFormat,
  waterGoal,
  dailyRecords,
  activeOrUpcomingPlan,
  lastExpiredPlan,
  t,
  isSnapshotMode = false,
  syncHint,
  saveHint,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
  onJumpToHoliday,
  onSyncWeek,
  onSaveCalendarImage,
  onOpenCertificate,
  onMarkMealPhotoMissing,
}: CalendarSnapshotViewProps) {
  const totalDays = useMemo(
    () => calculateTotalCompletedDays(dailyRecords),
    [dailyRecords]
  );
  const streak = useMemo(
    () => calculateCurrentStreak(dailyRecords, now),
    [dailyRecords, now]
  );
  const monthPrefix = `${viewYear}-${String(viewMonth0 + 1).padStart(2, '0')}`;
  const thisMonthCompleted = useMemo(
    () =>
      Object.values(dailyRecords).filter(
        (r) => r.completed && r.date.startsWith(monthPrefix)
      ).length,
    [dailyRecords, monthPrefix]
  );
  const totalCertificates = useMemo(
    () => countCollectedCertificates(dailyRecords, todayKey, waterGoal),
    [dailyRecords, todayKey, waterGoal]
  );
  const expiredCycleCertificates = useMemo(
    () =>
      lastExpiredPlan
        ? countCollectedCertificates(dailyRecords, todayKey, waterGoal, lastExpiredPlan)
        : 0,
    [dailyRecords, todayKey, waterGoal, lastExpiredPlan]
  );

  const selectedRecord = dailyRecords[selectedDate];
  const selectedBadge = getDayBadgeState(selectedDate, todayKey, selectedRecord, waterGoal);
  const selectedHoliday = useMemo(() => getChinaHoliday(selectedDate), [selectedDate]);
  const nextHoliday = useMemo(() => getNextChinaHoliday(now, 45), [now]);

  return (
    <View style={styles.wrapper}>
      {/* 核心统计（累计达标 / 连续 / 本月 / 收集奖状次数） */}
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
        <View style={[styles.statCard, styles.certStatCard]}>
          <Text style={[styles.statVal, { color: '#B91C1C' }]}>{totalCertificates}</Text>
          <Text style={[styles.statLabel, { color: '#92400E' }]}>
            🏅 {t.calendar.certificatesCount}
          </Text>
        </View>
      </View>

      {/* 周期结束后提醒用户截图/保存奖状日历 */}
      {!activeOrUpcomingPlan && lastExpiredPlan ? (
        <View style={styles.cycleEndedCard}>
          <Text style={styles.cycleEndedTitle}>
            🏆{' '}
            {formatTemplate(t.calendar.cycleEndedCertTitle, {
              count: expiredCycleCertificates,
            })}
          </Text>
          <Text style={styles.cycleEndedDesc}>
            {formatTemplate(t.calendar.cycleEndedCertDesc, {
              startDate: lastExpiredPlan.weekStartDate,
              endDate: lastExpiredPlan.weekEndDate,
            })}
          </Text>
          {!isSnapshotMode && onSaveCalendarImage ? (
            <Pressable style={styles.cycleSaveBtn} onPress={onSaveCalendarImage}>
              <Text style={styles.cycleSaveBtnText}>📸 {t.calendar.saveCalendarBtn}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* 中国法定节假日提醒 */}
      {nextHoliday ? (
        <Pressable
          style={styles.holidayBanner}
          onPress={() => onJumpToHoliday?.(nextHoliday.dateKey)}
        >
          <Text style={styles.holidayBannerText}>
            🎊{' '}
            {nextHoliday.daysUntil === 0
              ? formatTemplate(t.calendar.holidayToday, { name: nextHoliday.holiday.name })
              : formatTemplate(t.calendar.holidayUpcoming, {
                  date: nextHoliday.dateKey,
                  name: nextHoliday.holiday.name,
                  days: nextHoliday.daysUntil,
                })}
          </Text>
        </Pressable>
      ) : null}

      {/* 上方大日历视图 */}
      <MonthCalendar
        year={viewYear}
        monthIndex0={viewMonth0}
        selectedDate={selectedDate}
        todayKey={todayKey}
        waterGoal={waterGoal}
        weekdaysShort={t.weekdaysShort}
        dailyRecords={dailyRecords}
        certProps={{
          title: t.calendar.certificateTitle,
          subtitle: t.calendar.certificateSubtitle,
          countLabel: t.calendar.certificatesCount,
          resetHint: t.calendar.certificateResetHint,
          collectedCount: totalCertificates,
          onPressTodayCert: () => onOpenCertificate?.(todayKey, false),
        }}
        onSelectDate={(dk) => onSelectDate?.(dk)}
        onPrevMonth={() => onPrevMonth?.()}
        onNextMonth={() => onNextMonth?.()}
      />

      {/* 整周同步系统日历 + 手动保存整页日历到相册（截图模式下隐藏纯操作提示） */}
      {!isSnapshotMode ? (
        <View style={styles.weekSyncCard}>
          {activeOrUpcomingPlan ? (
            <Text style={styles.weekSyncMeta}>
              📆 {activeOrUpcomingPlan.weekStartDate} ~ {activeOrUpcomingPlan.weekEndDate} ·{' '}
              {formatMinutes(activeOrUpcomingPlan.startMinutes, timeFormat)} –{' '}
              {formatMinutes(activeOrUpcomingPlan.endMinutes, timeFormat)}
            </Text>
          ) : null}
          <View style={styles.actionRow}>
            {activeOrUpcomingPlan && onSyncWeek ? (
              <Pressable style={[styles.syncBtn, { flex: 1 }]} onPress={onSyncWeek}>
                <Text style={styles.syncBtnText}>📅 {t.today.syncCalendarBtn}</Text>
              </Pressable>
            ) : null}
            {onSaveCalendarImage ? (
              <Pressable style={[styles.saveAlbumBtn, { flex: 1 }]} onPress={onSaveCalendarImage}>
                <Text style={styles.saveAlbumBtnText}>🖼️ {t.calendar.saveCalendarBtn}</Text>
              </Pressable>
            ) : null}
          </View>
          {syncHint ? <Text style={styles.syncHint}>{syncHint}</Text> : null}
          {saveHint ? <Text style={styles.syncHint}>{saveHint}</Text> : null}
        </View>
      ) : null}

      {/* 选中日期详情（当日达标且未过12点时，左上角给同款红领巾织带；过12点消除并升级为奖状） */}
      <View style={styles.detailCard}>
        {selectedBadge.hasRedScarf ? (
          <RedScarfRibbonCorner label={t.calendar.redScarfBadge} />
        ) : null}

        <View
          style={[
            styles.detailHeader,
            selectedBadge.hasRedScarf && styles.detailHeaderWithRibbon,
          ]}
        >
          <View style={styles.detailTitleRow}>
            <Text style={styles.detailTitle}>
              {t.calendar.selectedDayTitle} · {selectedDate}
            </Text>
            {selectedBadge.hasFlower ? (
              <View style={styles.flowerChip}>
                <LittleRedFlowerIcon size={14} />
                <Text style={styles.flowerChipText}>{t.calendar.flowerAllMetBadge}</Text>
              </View>
            ) : null}
          </View>

          {selectedHoliday ? (
            <View style={styles.holidayChip}>
              <Text style={styles.holidayChipText}>🎊 {selectedHoliday.name}</Text>
            </View>
          ) : null}

          {selectedBadge.hasCertificate ? (
            <Pressable
              style={styles.certChip}
              onPress={() => onOpenCertificate?.(selectedDate, selectedDate < todayKey)}
            >
              <CertificateMiniIcon size={13} />
              <Text style={styles.certChipText}>{t.calendar.certificateTitle}</Text>
            </Pressable>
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
                  💧 {selectedRecord.waterCups} / {waterGoal} {t.common.cupsUnit}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{t.calendar.poopLabel}</Text>
                <Text style={styles.infoValue}>
                  {(selectedRecord.poopCount ?? 0) >= 1
                    ? `💩 ${t.today.poopDoneBadge} (${selectedRecord.poopCount} ${t.today.poopTimesUnit})`
                    : t.calendar.statusIncomplete}
                </Text>
              </View>
              {selectedRecord.todayWeight ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>{t.today.todayWeightLabel}</Text>
                  <Text style={styles.infoValue}>
                    ⚖️ {selectedRecord.todayWeight} {t.today.weightUnit}
                  </Text>
                </View>
              ) : null}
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
                            onError={() => onMarkMealPhotoMissing?.(selectedDate, m.id)}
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 14,
    backgroundColor: Theme.bg,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: Theme.card,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Theme.border,
  },
  certStatCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  statVal: {
    fontSize: 22,
    fontWeight: '700',
    color: Theme.text,
  },
  statLabel: {
    fontSize: 11,
    color: Theme.textSecondary,
    marginTop: 4,
    fontWeight: '600',
  },
  cycleEndedCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    gap: 8,
  },
  cycleEndedTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B91C1C',
  },
  cycleEndedDesc: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 18,
    fontWeight: '600',
  },
  cycleSaveBtn: {
    backgroundColor: '#DC2626',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  cycleSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  holidayBanner: {
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  holidayBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B91C1C',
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
  actionRow: {
    flexDirection: 'row',
    gap: 8,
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
    fontWeight: '600',
  },
  saveAlbumBtn: {
    backgroundColor: '#000000',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  saveAlbumBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  syncHint: {
    fontSize: 12,
    color: Theme.success,
    textAlign: 'center',
    fontWeight: '600',
  },
  detailCard: {
    backgroundColor: Theme.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
    position: 'relative',
    overflow: 'hidden',
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailHeaderWithRibbon: {
    paddingLeft: 42,
  },
  detailTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'wrap',
  },
  detailTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.text,
  },
  flowerChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  flowerChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#DC2626',
  },
  certChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  certChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#B45309',
  },
  holidayChip: {
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  holidayChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#DC2626',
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

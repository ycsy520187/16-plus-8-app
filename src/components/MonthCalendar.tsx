import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  CertificateMiniIcon,
  getDayBadgeState,
  LittleRedFlowerIcon,
  RedScarfIcon,
  TodayCertificateBanner,
} from '@/src/components/CalendarBadges';
import { Theme } from '@/src/theme';
import type { DailyRecord } from '@/src/types';
import { getChinaHoliday } from '@/src/utils/holidays';
import { buildMonthGrid } from '@/src/utils/time';

export interface MonthCalendarCertProps {
  title: string;
  subtitle: string;
  countLabel: string;
  resetHint: string;
  collectedCount: number;
  onPressTodayCert?: () => void;
}

interface MonthCalendarProps {
  year: number;
  monthIndex0: number;
  selectedDate: string;
  todayKey: string;
  waterGoal: number;
  weekdaysShort: string[];
  dailyRecords: Record<string, DailyRecord>;
  certProps?: MonthCalendarCertProps;
  onSelectDate: (dateKey: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

export function MonthCalendar({
  year,
  monthIndex0,
  selectedDate,
  todayKey,
  waterGoal,
  weekdaysShort,
  dailyRecords,
  certProps,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: MonthCalendarProps) {
  const cells = buildMonthGrid(year, monthIndex0);
  const todayBadge = getDayBadgeState(todayKey, todayKey, dailyRecords[todayKey], waterGoal);

  return (
    <View style={styles.card}>
      {/* 今日全部达标时，在上方大日历中显现今日专属奖状（过晚上 12 点 todayKey 切换后自动清空） */}
      {todayBadge.isAllMet && certProps ? (
        <TodayCertificateBanner
          title={certProps.title}
          subtitle={certProps.subtitle}
          dateKey={todayKey}
          collectedCount={certProps.collectedCount}
          countLabel={certProps.countLabel}
          resetHint={certProps.resetHint}
          onPress={certProps.onPressTodayCert}
        />
      ) : null}

      <View style={styles.header}>
        <Pressable onPress={onPrevMonth} style={styles.navBtn}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.monthTitle}>
          {year}-{String(monthIndex0 + 1).padStart(2, '0')}
        </Text>
        <Pressable onPress={onNextMonth} style={styles.navBtn}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>

      <View style={styles.weekHeader}>
        {weekdaysShort.map((label) => (
          <View key={label} style={styles.weekCell}>
            <Text style={styles.weekText}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((dateKey, idx) => {
          if (!dateKey) {
            return <View key={`empty_${idx}`} style={styles.dayCell} />;
          }
          const rec = dailyRecords[dateKey];
          const isCompleted = !!rec?.completed;
          const badge = getDayBadgeState(dateKey, todayKey, rec, waterGoal);
          const isSelected = dateKey === selectedDate;
          const isToday = dateKey === todayKey;
          const dayNum = Number(dateKey.split('-')[2]);
          const holiday = getChinaHoliday(dateKey);

          return (
            <Pressable
              key={dateKey}
              style={styles.dayCell}
              onPress={() => onSelectDate(dateKey)}
            >
              <View
                style={[
                  styles.dayBubble,
                  isCompleted && styles.completedBubble,
                  holiday && !isSelected && !isCompleted && styles.holidayBubble,
                  isToday && styles.todayRing,
                  isSelected && styles.selectedBubble,
                ]}
              >
                {/* 当日达标（未过12点）给红领巾；过12点自动消除并升级为奖状在上方日历显现 */}
                {badge.hasRedScarf ? (
                  <View style={styles.topLeftBadge}>
                    <RedScarfIcon size={12} />
                  </View>
                ) : badge.hasCertificate ? (
                  <View style={styles.topLeftBadge}>
                    <CertificateMiniIcon size={12} />
                  </View>
                ) : null}

                {holiday ? (
                  <Text style={[styles.holidayBadge, isSelected && styles.holidayBadgeSelected]}>
                    休
                  </Text>
                ) : null}

                <Text
                  style={[
                    styles.dayText,
                    holiday && !isSelected && styles.holidayDayText,
                    isCompleted && styles.completedDayText,
                    isSelected && styles.selectedDayText,
                  ]}
                >
                  {dayNum}
                </Text>

                {/* 全部达标：当日标一朵小红花 */}
                {badge.hasFlower ? (
                  <View style={styles.bottomFlowerBadge}>
                    <LittleRedFlowerIcon size={11} />
                  </View>
                ) : holiday ? (
                  <Text
                    style={[styles.holidayShort, isSelected && styles.holidayShortSelected]}
                    numberOfLines={1}
                  >
                    {holiday.shortName}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Theme.card,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: {
    fontSize: 22,
    color: Theme.text,
    fontWeight: '700',
    lineHeight: 24,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: Theme.text,
  },
  weekHeader: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  weekText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  dayBubble: {
    width: '90%',
    maxWidth: 44,
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  completedBubble: {
    backgroundColor: '#FEF2F2',
  },
  holidayBubble: {
    backgroundColor: '#FEF2F2',
  },
  todayRing: {
    borderWidth: 1.5,
    borderColor: Theme.primary,
  },
  selectedBubble: {
    backgroundColor: Theme.primary,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.text,
  },
  holidayDayText: {
    color: '#DC2626',
  },
  completedDayText: {
    color: '#B91C1C',
    fontWeight: '700',
  },
  selectedDayText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  topLeftBadge: {
    position: 'absolute',
    top: 1,
    left: 2,
  },
  bottomFlowerBadge: {
    position: 'absolute',
    bottom: 1,
    right: 2,
  },
  holidayBadge: {
    position: 'absolute',
    top: 2,
    right: 3,
    fontSize: 8,
    fontWeight: '600',
    color: '#DC2626',
  },
  holidayBadgeSelected: {
    color: '#FCA5A5',
  },
  holidayShort: {
    fontSize: 8,
    fontWeight: '700',
    color: '#DC2626',
    marginTop: -1,
  },
  holidayShortSelected: {
    color: '#FECACA',
  },
});

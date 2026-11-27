import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Theme } from '@/src/theme';
import type { DailyRecord } from '@/src/types';
import { buildMonthGrid } from '@/src/utils/time';

interface MonthCalendarProps {
  year: number;
  monthIndex0: number;
  selectedDate: string;
  todayKey: string;
  weekdaysShort: string[];
  dailyRecords: Record<string, DailyRecord>;
  onSelectDate: (dateKey: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}

export function MonthCalendar({
  year,
  monthIndex0,
  selectedDate,
  todayKey,
  weekdaysShort,
  dailyRecords,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: MonthCalendarProps) {
  const cells = buildMonthGrid(year, monthIndex0);

  return (
    <View style={styles.card}>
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
          const hasActivity = !!rec && (rec.meals.length > 0 || rec.waterCups > 0 || !!rec.actualStartAt);
          const isSelected = dateKey === selectedDate;
          const isToday = dateKey === todayKey;
          const dayNum = Number(dateKey.split('-')[2]);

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
                  !isCompleted && hasActivity && styles.activityBubble,
                  isToday && styles.todayRing,
                  isSelected && styles.selectedBubble,
                ]}
              >
                <Text
                  style={[
                    styles.dayText,
                    isCompleted && styles.completedDayText,
                    isSelected && styles.selectedDayText,
                  ]}
                >
                  {dayNum}
                </Text>
                {rec && rec.meals.length > 0 ? (
                  <View
                    style={[
                      styles.photoDot,
                      isSelected && { backgroundColor: '#FFFFFF' },
                    ]}
                  />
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
    fontWeight: '800',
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
    width: '86%',
    maxWidth: 40,
    aspectRatio: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedBubble: {
    backgroundColor: Theme.successLight,
  },
  activityBubble: {
    backgroundColor: Theme.primaryLight,
  },
  todayRing: {
    borderWidth: 1.5,
    borderColor: Theme.primary,
  },
  selectedBubble: {
    backgroundColor: Theme.primary,
  },
  dayText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.text,
  },
  completedDayText: {
    color: Theme.success,
    fontWeight: '800',
  },
  selectedDayText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  photoDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Theme.primary,
    position: 'absolute',
    bottom: 4,
  },
});

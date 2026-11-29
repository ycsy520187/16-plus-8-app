import React, { useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import ViewShot from 'react-native-view-shot';

import {
  CertificateModal,
  countCollectedCertificates,
} from '@/src/components/CalendarBadges';
import { CalendarSnapshotView } from '@/src/components/CalendarSnapshotView';
import { useApp } from '@/src/context/AppContext';
import { saveSnapshotToDedicatedAlbum } from '@/src/services/media';
import { Theme } from '@/src/theme';

export default function CalendarScreen() {
  const {
    now,
    state,
    t,
    todayKey,
    currentWeekPlan,
    upcomingWeekPlan,
    lastExpiredPlan,
    syncCurrentWeekToSystemCalendar,
    markMealPhotoMissing,
  } = useApp();

  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth0, setViewMonth0] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [syncHint, setSyncHint] = useState<string | null>(null);
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const [certModalTarget, setCertModalTarget] = useState<{
    dateKey: string;
    isPast: boolean;
  } | null>(null);

  const captureContainerRef = useRef<React.ComponentRef<typeof ViewShot>>(null);
  const timeFormat = state.settings.timeFormat;
  const waterGoal = state.settings.waterReminder.dailyGoalCups;
  const activeOrUpcomingPlan = currentWeekPlan ?? upcomingWeekPlan;

  const totalCertificates = useMemo(
    () => countCollectedCertificates(state.dailyRecords, todayKey, waterGoal),
    [state.dailyRecords, todayKey, waterGoal]
  );

  const handleJumpToHoliday = (dateKey: string) => {
    const [y, m] = dateKey.split('-').map(Number);
    setViewYear(y);
    setViewMonth0((m || 1) - 1);
    setSelectedDate(dateKey);
  };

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

  const handleSaveCalendarImage = async () => {
    if (Platform.OS === 'web') {
      setSaveHint(t.common.notAvailableWeb);
      setTimeout(() => setSaveHint(null), 3000);
      return;
    }
    if (!captureContainerRef.current?.capture) return;
    try {
      const uri = await captureContainerRef.current.capture();
      const res = await saveSnapshotToDedicatedAlbum(uri, state.settings.albumName);
      setSaveHint(
        res.savedToAlbum
          ? `${t.calendar.calendarSavedAlbumToast}: ${state.settings.albumName}`
          : t.today.savedLocalOnlyToast
      );
      setTimeout(() => setSaveHint(null), 3400);
    } catch {
      setSaveHint(t.common.failed);
      setTimeout(() => setSaveHint(null), 3000);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ViewShot
        ref={captureContainerRef}
        options={{ format: 'png', quality: 0.95, result: 'tmpfile' }}
        style={styles.captureFrame}
      >
        <CalendarSnapshotView
          now={now}
          todayKey={todayKey}
          viewYear={viewYear}
          viewMonth0={viewMonth0}
          selectedDate={selectedDate}
          timeFormat={timeFormat}
          waterGoal={waterGoal}
          dailyRecords={state.dailyRecords}
          activeOrUpcomingPlan={activeOrUpcomingPlan}
          lastExpiredPlan={lastExpiredPlan}
          t={t}
          syncHint={syncHint}
          saveHint={saveHint}
          onSelectDate={setSelectedDate}
          onPrevMonth={handlePrevMonth}
          onNextMonth={handleNextMonth}
          onJumpToHoliday={handleJumpToHoliday}
          onSyncWeek={() => void handleSyncWeek()}
          onSaveCalendarImage={() => void handleSaveCalendarImage()}
          onOpenCertificate={(dateKey, isPast) => setCertModalTarget({ dateKey, isPast })}
          onMarkMealPhotoMissing={markMealPhotoMissing}
        />
      </ViewShot>

      <CertificateModal
        visible={!!certModalTarget}
        title={t.calendar.certificateTitle}
        dateKey={certModalTarget?.dateKey ?? todayKey}
        body={
          certModalTarget?.isPast ? t.calendar.certificatePastBody : t.calendar.certificateBody
        }
        collectedCount={totalCertificates}
        countLabel={t.calendar.certificatesCount}
        closeLabel={t.common.close}
        onClose={() => setCertModalTarget(null)}
      />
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
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  captureFrame: {
    backgroundColor: Theme.bg,
  },
});

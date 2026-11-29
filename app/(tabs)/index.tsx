import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import ViewShot from 'react-native-view-shot';

import { countCollectedCertificates } from '@/src/components/CalendarBadges';
import { CalendarSnapshotView } from '@/src/components/CalendarSnapshotView';
import { CountdownRing } from '@/src/components/CountdownRing';
import { MealPhotoModal } from '@/src/components/MealPhotoModal';
import { useApp } from '@/src/context/AppContext';
import { formatTemplate } from '@/src/i18n';
import {
  captureMealPhoto,
  pickMealPhotoFromLibrary,
  saveSnapshotToDedicatedAlbum,
} from '@/src/services/media';
import { Theme } from '@/src/theme';
import type { MealPhoto } from '@/src/types';
import {
  formatFullTimestamp,
  formatIsoTime,
  formatMinutes,
  getCycleDayNumber,
  getCycleRemainingDays,
  getPlanCycleDays,
} from '@/src/utils/time';

export default function TodayScreen() {
  const router = useRouter();
  const {
    now,
    state,
    t,
    currentWeekPlan,
    upcomingWeekPlan,
    lastExpiredPlan,
    todayKey,
    todayRecord,
    liveStatus,
    startTodayEating,
    completeTodayEating,
    addWaterCup,
    addPoopCount,
    addMealPhoto,
    deleteMealPhoto,
    markMealPhotoMissing,
    lockInitialWeight,
    recordTodayWeight,
    triggerAlarmSync,
    syncCurrentWeekToSystemCalendar,
  } = useApp();

  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  const [pendingCapturedAt, setPendingCapturedAt] = useState<string>(() => new Date().toISOString());
  const [zoomMeal, setZoomMeal] = useState<MealPhoto | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [initWeightDraft, setInitWeightDraft] = useState<string>('');
  const [todayWeightDraft, setTodayWeightDraft] = useState<string>('');
  const [capturingCalendar, setCapturingCalendar] = useState<boolean>(false);

  const offscreenCalendarRef = useRef<React.ComponentRef<typeof ViewShot>>(null);

  const timeFormat = state.settings.timeFormat;
  const initialWeight = (state.settings.initialWeight ?? '').trim();
  const initialWeightLocked = !!state.settings.initialWeightLocked && !!initialWeight;
  const todayWeight = (todayRecord?.todayWeight ?? '').trim();
  const waterCups = todayRecord?.waterCups ?? 0;
  const poopCount = todayRecord?.poopCount ?? 0;
  const poopDone = poopCount >= 1;
  const waterGoal = state.settings.waterReminder.dailyGoalCups;
  const waterRatio = Math.min(1, waterCups / Math.max(1, waterGoal));
  const meals = todayRecord?.meals ?? [];

  const expiredCycleCertificates = useMemo(
    () =>
      lastExpiredPlan
        ? countCollectedCertificates(state.dailyRecords, todayKey, waterGoal, lastExpiredPlan)
        : 0,
    [state.dailyRecords, todayKey, waterGoal, lastExpiredPlan]
  );

  // 喝水与噗噗 +1 动画共享值
  const waterScale = useSharedValue(1);
  const waterFloatY = useSharedValue(0);
  const waterFloatOpacity = useSharedValue(0);
  const waterProgressAnim = useSharedValue(waterRatio);

  const poopScale = useSharedValue(1);
  const poopRotate = useSharedValue(0);
  const poopFloatY = useSharedValue(0);
  const poopFloatOpacity = useSharedValue(0);

  useEffect(() => {
    waterProgressAnim.set(withSpring(waterRatio, { damping: 14, stiffness: 150 }));
  }, [waterRatio, waterProgressAnim]);

  const waterCountAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: waterScale.value }],
  }));

  const waterFloatAnimStyle = useAnimatedStyle(() => ({
    opacity: waterFloatOpacity.value,
    transform: [{ translateY: waterFloatY.value }],
  }));

  const waterBarAnimStyle = useAnimatedStyle(() => ({
    width: `${Math.round(waterProgressAnim.value * 100)}%`,
  }));

  const poopEmojiAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: poopScale.value }, { rotate: `${poopRotate.value}deg` }],
  }));

  const poopCountAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: poopScale.value }],
  }));

  const poopFloatAnimStyle = useAnimatedStyle(() => ({
    opacity: poopFloatOpacity.value,
    transform: [{ translateY: poopFloatY.value }],
  }));

  const showToast = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // 保存今日体重后，离屏渲染完整日历页面并自动截图保存到相册
  useEffect(() => {
    if (!capturingCalendar) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        if (Platform.OS === 'web' || !offscreenCalendarRef.current?.capture) {
          if (!cancelled) {
            showToast(t.today.todayWeightSavedOnlyToast);
          }
          return;
        }
        const uri = await offscreenCalendarRef.current.capture();
        const res = await saveSnapshotToDedicatedAlbum(uri, state.settings.albumName);
        if (!cancelled) {
          showToast(
            res.savedToAlbum
              ? `${t.today.todayWeightSavedWithCalToast}: ${state.settings.albumName}`
              : t.today.todayWeightSavedOnlyToast
          );
        }
      } catch {
        if (!cancelled) {
          showToast(t.today.todayWeightSavedOnlyToast);
        }
      } finally {
        if (!cancelled) {
          setCapturingCalendar(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [capturingCalendar, state.settings.albumName, t.today]);

  const sanitizeWeight = (text: string) =>
    text.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');

  const handleLockInitialWeight = () => {
    const val = initWeightDraft.trim();
    if (!val || Number.isNaN(Number(val)) || Number(val) <= 0) return;
    if (Platform.OS === 'web') {
      if (lockInitialWeight(val)) setInitWeightDraft('');
      return;
    }
    Alert.alert(t.today.initialWeightLabel, t.today.lockWeightConfirm, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.confirm,
        onPress: () => {
          if (lockInitialWeight(val)) setInitWeightDraft('');
        },
      },
    ]);
  };

  const commitTodayWeight = (val: string) => {
    if (recordTodayWeight(val)) {
      setTodayWeightDraft('');
      if (Platform.OS === 'web') {
        showToast(t.today.todayWeightSavedOnlyToast);
      } else {
        setCapturingCalendar(true);
      }
    }
  };

  const handleSaveTodayWeight = () => {
    if (!currentWeekPlan) {
      showToast(t.today.todayWeightNeedPlanHint);
      return;
    }
    const val = todayWeightDraft.trim();
    if (todayWeight) return;
    if (!val || Number.isNaN(Number(val)) || Number(val) <= 0) return;
    if (Platform.OS === 'web') {
      commitTodayWeight(val);
      return;
    }
    Alert.alert(t.today.todayWeightLabel, t.today.todayWeightOnceConfirm, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.confirm,
        onPress: () => commitTodayWeight(val),
      },
    ]);
  };

  const getPoopAlertTip = (count: number): { text: string; isWarn: boolean } | null => {
    if (count === 0) return { text: t.today.poopNotMetTip, isWarn: false };
    if (count === 1) return null;
    if (count === 2) return { text: t.today.poopOver2Tip, isWarn: true };
    if (count === 3) return { text: t.today.poopOver3Tip, isWarn: true };
    if (count === 4) return { text: t.today.poopOver4Tip, isWarn: true };
    return { text: t.today.poopOver5Tip, isWarn: true };
  };

  const waterOverThreshold = Math.min(8, waterGoal);
  const waterStatusTip: { text: string; isWarn: boolean } | null =
    waterCups < waterGoal
      ? { text: t.today.waterNotMetTip, isWarn: false }
      : waterCups > 8 || waterCups > waterGoal
        ? { text: t.today.waterOverTip, isWarn: true }
        : null;

  const poopStatusTip = getPoopAlertTip(poopCount);

  const handleAddWater = () => {
    const nextCups = waterCups + 1;
    addWaterCup(1);

    // 每次 +1 触发弹性缩放 + 上浮飘字动画
    waterScale.set(
      withSequence(
        withSpring(1.24, { damping: 8, stiffness: 260 }),
        withSpring(1, { damping: 12, stiffness: 220 })
      )
    );
    waterFloatY.set(0);
    waterFloatOpacity.set(1);
    waterFloatY.set(withTiming(-28, { duration: 600 }));
    waterFloatOpacity.set(withTiming(0, { duration: 600 }));

    if (nextCups > 8 || nextCups > waterOverThreshold && nextCups > waterGoal) {
      showToast(`💧 ${t.today.waterOverTip}`);
    }
  };

  const handleAddPoop = () => {
    const nextCount = poopCount + 1;
    addPoopCount(1);

    // 每次 +1 触发摇晃弹跳 + 上浮飘字动画
    poopScale.set(
      withSequence(
        withSpring(1.28, { damping: 7, stiffness: 280 }),
        withSpring(1, { damping: 12, stiffness: 220 })
      )
    );
    poopRotate.set(
      withSequence(
        withTiming(-16, { duration: 75 }),
        withTiming(16, { duration: 75 }),
        withTiming(-10, { duration: 75 }),
        withTiming(0, { duration: 75 })
      )
    );
    poopFloatY.set(0);
    poopFloatOpacity.set(1);
    poopFloatY.set(withTiming(-28, { duration: 620 }));
    poopFloatOpacity.set(withTiming(0, { duration: 620 }));

    const nextTip = getPoopAlertTip(nextCount);
    if (nextTip && nextTip.isWarn) {
      showToast(`💩 ${nextTip.text}`);
    }
  };

  const handleTakePhoto = async () => {
    const uri = await captureMealPhoto();
    if (uri) {
      setPendingCapturedAt(new Date().toISOString());
      setPendingPhotoUri(uri);
    }
  };

  const handlePickPhoto = async () => {
    const uri = await pickMealPhotoFromLibrary();
    if (uri) {
      setPendingCapturedAt(new Date().toISOString());
      setPendingPhotoUri(uri);
    }
  };

  const handleSaveMeal = async (note: string) => {
    if (!pendingPhotoUri) return;
    const res = await addMealPhoto(pendingPhotoUri, note);
    setPendingPhotoUri(null);
    showToast(
      res.savedToAlbum
        ? `${t.today.savedToAlbumToast}: ${state.settings.albumName}`
        : t.today.savedLocalOnlyToast
    );
  };

  const handleCompleteToday = async () => {
    await completeTodayEating();
    if (state.settings.calendarSyncEnabled) {
      showToast(t.today.calendarSyncedToast);
    }
  };

  const handleSyncAlarm = async () => {
    const res = await triggerAlarmSync('both');
    if (!res) return;
    if (Platform.OS === 'web') {
      showToast(res.message);
      return;
    }
    Alert.alert(t.today.alarmSyncedTitle, res.message);
  };

  const handleSyncCalendar = async () => {
    const ok = await syncCurrentWeekToSystemCalendar();
    showToast(ok ? t.today.calendarSyncedToast : t.common.denied);
  };

  const cycleDay = currentWeekPlan ? getCycleDayNumber(currentWeekPlan, now) : 0;
  const cycleTotal = currentWeekPlan ? getPlanCycleDays(currentWeekPlan) : 7;
  const remainingDays = currentWeekPlan ? getCycleRemainingDays(currentWeekPlan, now) : 0;

  const windowRangeText = currentWeekPlan
    ? `${formatMinutes(currentWeekPlan.startMinutes, timeFormat)} – ${formatMinutes(currentWeekPlan.endMinutes, timeFormat)}`
    : '--:-- – --:--';

  const phaseTitle =
    liveStatus.phase === 'eating'
      ? t.today.phaseEating
      : liveStatus.phase === 'before_window'
        ? t.today.phaseBefore
        : t.today.phaseAfter;

  const subLabel =
    liveStatus.phase === 'eating' ? t.today.remainingToEnd : `${t.today.windowLabel}`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* 顶部周期状态条 */}
      <View style={styles.topHeader}>
        <Text style={styles.subtitle}>{windowRangeText}</Text>
        <View style={[styles.lockChip, currentWeekPlan ? styles.lockChipActive : styles.lockChipWarn]}>
          <Text
            style={[
              styles.lockChipText,
              currentWeekPlan ? styles.lockChipTextActive : styles.lockChipTextWarn,
            ]}
          >
            {currentWeekPlan
              ? `🔒 ${formatTemplate(t.weekly.cycleDayProgress, { day: cycleDay, total: cycleTotal })} · ${formatTemplate(
                  t.weekly.cycleRemainingTag,
                  { days: remainingDays }
                )}`
              : `🔓 ${t.common.unlocked}`}
          </Text>
        </View>
      </View>

      {bannerMsg ? (
        <View style={styles.toastBanner}>
          <Text style={styles.toastText}>{bannerMsg}</Text>
        </View>
      ) : null}

      {/* 若当前没有进行中的周期 */}
      {!currentWeekPlan ? (
        upcomingWeekPlan ? (
          <View style={styles.setupCard}>
            <Text style={styles.setupEmoji}>🗓️</Text>
            <Text style={styles.setupTitle}>{t.today.upcomingNoticeTitle}</Text>
            <Text style={styles.setupDesc}>
              {formatTemplate(t.today.upcomingNoticeDesc, {
                startDate: upcomingWeekPlan.weekStartDate,
                endDate: upcomingWeekPlan.weekEndDate,
                window: `${formatMinutes(upcomingWeekPlan.startMinutes, timeFormat)}–${formatMinutes(
                  upcomingWeekPlan.endMinutes,
                  timeFormat
                )}`,
              })}
            </Text>
            <View style={styles.syncRow}>
              <Pressable style={styles.outlineBtn} onPress={handleSyncAlarm}>
                <Text style={styles.outlineBtnText}>⏰ {t.today.syncAlarmBtn}</Text>
              </Pressable>
              <Pressable style={styles.outlineBtn} onPress={handleSyncCalendar}>
                <Text style={styles.outlineBtnText}>📅 {t.today.syncCalendarBtn}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.setupCard}>
            <Text style={styles.setupEmoji}>{lastExpiredPlan ? '🏆' : '🔥'}</Text>
            <Text style={styles.setupTitle}>
              {lastExpiredPlan
                ? formatTemplate(t.calendar.cycleEndedCertTitle, {
                    count: expiredCycleCertificates,
                  })
                : t.today.needWeeklyPlanTitle}
            </Text>
            <Text style={styles.setupDesc}>
              {lastExpiredPlan
                ? formatTemplate(t.calendar.cycleEndedCertDesc, {
                    startDate: lastExpiredPlan.weekStartDate,
                    endDate: lastExpiredPlan.weekEndDate,
                  })
                : t.today.needWeeklyPlanDesc}
            </Text>
            <View style={styles.btnRow}>
              {lastExpiredPlan ? (
                <Pressable
                  style={styles.secondaryBtn}
                  onPress={() => router.push('/(tabs)/calendar')}
                >
                  <Text style={styles.secondaryBtnText}>📸 {t.calendar.saveCalendarBtn}</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={styles.primaryBtn}
                onPress={() => router.push('/(tabs)/weekly')}
              >
                <Text style={styles.primaryBtnText}>{t.today.goSetWeeklyPlan}</Text>
              </Pressable>
            </View>
          </View>
        )
      ) : (
        <View style={styles.card}>
          <CountdownRing
            phase={liveStatus.phase}
            progress={liveStatus.progress}
            remainingSeconds={liveStatus.remainingSeconds}
            phaseTitle={phaseTitle}
            subLabel={subLabel}
            windowRangeText={windowRangeText}
          />

          {/* 起止打卡时间记录 */}
          <View style={styles.timeRow}>
            <View style={styles.timeBox}>
              <Text style={styles.timeLabel}>{t.today.actualStartLabel}</Text>
              <Text style={styles.timeVal}>
                {todayRecord?.actualStartAt
                  ? formatIsoTime(todayRecord.actualStartAt, timeFormat)
                  : t.today.notCheckedIn}
              </Text>
            </View>
            <View style={styles.timeDivider} />
            <View style={styles.timeBox}>
              <Text style={styles.timeLabel}>{t.today.actualEndLabel}</Text>
              <Text style={styles.timeVal}>
                {todayRecord?.actualEndAt
                  ? formatIsoTime(todayRecord.actualEndAt, timeFormat)
                  : t.today.notCheckedIn}
              </Text>
            </View>
          </View>

          {/* 核心打卡按钮区 */}
          {todayRecord?.completed ? (
            <View style={styles.completedBox}>
              <Text style={styles.completedText}>✅ {t.today.completedBadge}</Text>
            </View>
          ) : (
            <View style={styles.btnRow}>
              {!todayRecord?.actualStartAt ? (
                <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={startTodayEating}>
                  <Text style={styles.primaryBtnText}>🍽️ {t.today.startEatingBtn}</Text>
                </Pressable>
              ) : null}
              <Pressable
                style={[styles.successBtn, { flex: 1 }]}
                onPress={handleCompleteToday}
              >
                <Text style={styles.primaryBtnText}>✅ {t.today.finishEatingBtn}</Text>
              </Pressable>
            </View>
          )}

          {/* 闹钟与日历快捷同步 */}
          <View style={styles.syncRow}>
            <Pressable style={styles.outlineBtn} onPress={handleSyncAlarm}>
              <Text style={styles.outlineBtnText}>⏰ {t.today.syncAlarmBtn}</Text>
            </Pressable>
            <Pressable style={styles.outlineBtn} onPress={handleSyncCalendar}>
              <Text style={styles.outlineBtnText}>📅 {t.today.syncCalendarBtn}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* 初始体重（锁定不可改） + 今日体重（需先选好周期和时间，提醒最后保存，并同步保存日历整页到相册） */}
      <View style={styles.weightSection}>
        <View style={styles.weightRow}>
          {/* 初始体重 */}
          <View style={styles.weightBox}>
            <Text style={styles.weightBoxLabel} numberOfLines={1}>
              ⚖️ {t.today.initialWeightLabel}
            </Text>
            {initialWeightLocked ? (
              <Text style={styles.weightLockedVal}>
                🔒 {initialWeight}
                <Text style={styles.weightUnitSmall}> {t.today.weightUnit}</Text>
              </Text>
            ) : (
              <View style={styles.weightMiniForm}>
                <TextInput
                  value={initWeightDraft}
                  onChangeText={(txt) => setInitWeightDraft(sanitizeWeight(txt))}
                  placeholder={t.today.initialWeightPlaceholder}
                  placeholderTextColor={Theme.textMuted}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  style={styles.weightMiniInput}
                />
                <Pressable style={styles.weightSaveBtn} onPress={handleLockInitialWeight}>
                  <Text style={styles.weightSaveText}>{t.common.save}</Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* 今日体重（选好周期后才可保存，每日限一次） */}
          <View style={styles.weightBox}>
            <Text style={styles.weightBoxLabel} numberOfLines={1}>
              📝 {t.today.todayWeightLabel}
            </Text>
            {todayWeight ? (
              <Text style={styles.weightLockedVal}>
                🔒 {todayWeight}
                <Text style={styles.weightUnitSmall}> {t.today.weightUnit}</Text>
              </Text>
            ) : !currentWeekPlan ? (
              <Pressable onPress={() => router.push('/(tabs)/weekly')}>
                <Text style={styles.weightDisabledText}>🔒 {t.today.todayWeightNeedPlanHint}</Text>
              </Pressable>
            ) : (
              <View style={styles.weightMiniForm}>
                <TextInput
                  value={todayWeightDraft}
                  onChangeText={(txt) => setTodayWeightDraft(sanitizeWeight(txt))}
                  placeholder={t.today.initialWeightPlaceholder}
                  placeholderTextColor={Theme.textMuted}
                  keyboardType="decimal-pad"
                  maxLength={6}
                  style={styles.weightMiniInput}
                />
                <Pressable style={styles.weightSaveBtn} onPress={handleSaveTodayWeight}>
                  <Text style={styles.weightSaveText}>{t.common.save}</Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

        {currentWeekPlan && !todayWeight ? (
          <View style={styles.weightLastTipBar}>
            <Text style={styles.weightLastTipText}>📌 {t.today.todayWeightLastTip}</Text>
          </View>
        ) : null}
      </View>

      {/* 喝水打卡卡片 */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>💧 {t.today.waterTitle}</Text>
          <Animated.Text style={[styles.waterCountBig, waterCountAnimStyle]}>
            {waterCups} / {waterGoal}
            <Text style={styles.waterUnit}> {t.common.cupsUnit}</Text>
          </Animated.Text>
        </View>

        <View style={styles.waterBarTrack}>
          <Animated.View style={[styles.waterBarFill, waterBarAnimStyle]} />
        </View>

        {waterStatusTip ? (
          <View
            style={[
              styles.statusTipBar,
              waterStatusTip.isWarn ? styles.statusTipBarWarn : styles.statusTipBarInfo,
            ]}
          >
            <Text
              style={[
                styles.statusTipText,
                waterStatusTip.isWarn ? styles.statusTipTextWarn : styles.statusTipTextInfo,
              ]}
            >
              {waterStatusTip.isWarn ? '⚠️ ' : '💬 '}
              {waterStatusTip.text}
            </Text>
          </View>
        ) : null}

        <View style={styles.waterActions}>
          <Pressable
            style={styles.waterMinusBtn}
            onPress={() => addWaterCup(-1)}
            disabled={waterCups <= 0}
          >
            <Text style={styles.waterMinusText}>-1</Text>
          </Pressable>
          <View style={styles.animatedBtnWrap}>
            <Animated.Text
              pointerEvents="none"
              style={[styles.floatPlusText, styles.floatPlusWater, waterFloatAnimStyle]}
            >
              +1 💧
            </Animated.Text>
            <Pressable style={styles.waterPlusBtn} onPress={handleAddWater}>
              <Text style={styles.waterPlusText}>💧 {t.today.addWaterBtn}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* 噗噗打卡卡片（每日默认 1 次） */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={styles.poopTitleRow}>
            <Animated.Text style={[styles.poopEmojiBadge, poopEmojiAnimStyle]}>💩</Animated.Text>
            <Text style={styles.sectionTitle}>{t.today.poopTitle}</Text>
            {poopDone ? (
              <View style={styles.poopDonePill}>
                <Text style={styles.poopDonePillText}>✨ {t.today.poopDoneBadge}</Text>
              </View>
            ) : null}
          </View>
          <Animated.Text style={[styles.poopCountBig, poopCountAnimStyle]}>
            {poopCount} / 1
            <Text style={styles.waterUnit}> {t.today.poopTimesUnit}</Text>
          </Animated.Text>
        </View>

        {poopStatusTip ? (
          <View
            style={[
              styles.statusTipBar,
              poopStatusTip.isWarn ? styles.statusTipBarWarn : styles.statusTipBarInfo,
            ]}
          >
            <Text
              style={[
                styles.statusTipText,
                poopStatusTip.isWarn ? styles.statusTipTextWarn : styles.statusTipTextInfo,
              ]}
            >
              {poopStatusTip.isWarn ? '🚨 ' : '💬 '}
              {poopStatusTip.text}
            </Text>
          </View>
        ) : null}

        <View style={styles.waterActions}>
          <Pressable
            style={styles.waterMinusBtn}
            onPress={() => addPoopCount(-1)}
            disabled={poopCount <= 0}
          >
            <Text style={styles.waterMinusText}>-1</Text>
          </Pressable>
          <View style={styles.animatedBtnWrap}>
            <Animated.Text
              pointerEvents="none"
              style={[styles.floatPlusText, styles.floatPlusPoop, poopFloatAnimStyle]}
            >
              +1 💩
            </Animated.Text>
            <Pressable
              style={[styles.poopPlusBtn, poopDone && styles.poopPlusBtnDone]}
              onPress={handleAddPoop}
            >
              <Text style={styles.waterPlusText}>💩 {t.today.poopBtn}</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* 今日餐食记录 */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>📸 {t.today.mealLogTitle}</Text>
          <Text style={styles.mealCountPill}>{meals.length}</Text>
        </View>

        <View style={styles.mealWeightTip}>
          <Text style={styles.mealWeightTipText}>{t.today.mealWeightEmptyHint}</Text>
        </View>

        <View style={styles.btnRow}>
          <Pressable style={[styles.primaryBtn, { flex: 1 }]} onPress={handleTakePhoto}>
            <Text style={styles.primaryBtnText}>📷 {t.today.takePhotoBtn}</Text>
          </Pressable>
          <Pressable style={[styles.secondaryBtn, { flex: 0.85 }]} onPress={handlePickPhoto}>
            <Text style={styles.secondaryBtnText}>🖼️ {t.today.pickPhotoBtn}</Text>
          </Pressable>
        </View>

        {meals.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyText}>{t.today.emptyMeals}</Text>
          </View>
        ) : (
          <View style={styles.mealList}>
            {meals.map((meal) => {
              const fullTime = formatFullTimestamp(meal.takenAt, timeFormat);
              if (meal.deleted) {
                return (
                  <View key={meal.id} style={styles.deletedMealCard}>
                    <View style={styles.deletedHeader}>
                      <Text style={styles.deletedNoticeText}>
                        🗑️ {formatTemplate(t.today.photoDeletedNotice, { time: fullTime })}
                      </Text>
                      <View
                        style={[
                          styles.windowTag,
                          meal.withinWindow ? styles.inWindowTag : styles.outWindowTag,
                        ]}
                      >
                        <Text
                          style={[
                            styles.windowTagText,
                            meal.withinWindow ? styles.inWindowTagText : styles.outWindowTagText,
                          ]}
                        >
                          {meal.withinWindow ? t.today.withinWindowTag : t.today.outsideWindowTag}
                        </Text>
                      </View>
                    </View>
                    {meal.note ? <Text style={styles.deletedNote}>{meal.note}</Text> : null}
                  </View>
                );
              }

              return (
                <View key={meal.id} style={styles.mealCardLarge}>
                  <Pressable
                    style={styles.mealImageFrame}
                    onPress={() => setZoomMeal(meal)}
                  >
                    <Image
                      source={{ uri: meal.localUri }}
                      style={styles.mealImageLarge}
                      resizeMode="cover"
                      onError={() => markMealPhotoMissing(todayKey, meal.id)}
                    />
                    <View style={styles.photoWatermark}>
                      <Text style={styles.photoWatermarkText}>⏱ {fullTime}</Text>
                    </View>
                  </Pressable>

                  <View style={styles.mealCardFooter}>
                    <View style={styles.mealFooterLeft}>
                      <View style={styles.mealTopLine}>
                        <Text style={styles.mealTime}>{fullTime}</Text>
                        <View
                          style={[
                            styles.windowTag,
                            meal.withinWindow ? styles.inWindowTag : styles.outWindowTag,
                          ]}
                        >
                          <Text
                            style={[
                              styles.windowTagText,
                              meal.withinWindow ? styles.inWindowTagText : styles.outWindowTagText,
                            ]}
                          >
                            {meal.withinWindow ? t.today.withinWindowTag : t.today.outsideWindowTag}
                          </Text>
                        </View>
                      </View>
                      {meal.note ? <Text style={styles.mealNote}>{meal.note}</Text> : null}
                      {meal.albumName ? (
                        <Text style={styles.albumSavedLine}>📁 {meal.albumName}</Text>
                      ) : null}
                    </View>

                    <Pressable
                      style={styles.deleteTextBtn}
                      onPress={() => void deleteMealPhoto(todayKey, meal.id)}
                    >
                      <Text style={styles.deleteTextBtnLabel}>{t.today.deletePhotoBtn}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* 离屏渲染容器：保存今日体重时，同步将整个日历页面（含刚保存的体重与今日详情）截图保存到相册 */}
      {capturingCalendar ? (
        <View style={styles.offscreenHost} pointerEvents="none">
          <ViewShot
            ref={offscreenCalendarRef}
            options={{ format: 'png', quality: 0.95, result: 'tmpfile' }}
            style={styles.offscreenCapture}
          >
            <CalendarSnapshotView
              now={now}
              todayKey={todayKey}
              viewYear={now.getFullYear()}
              viewMonth0={now.getMonth()}
              selectedDate={todayKey}
              timeFormat={timeFormat}
              waterGoal={waterGoal}
              dailyRecords={state.dailyRecords}
              activeOrUpcomingPlan={currentWeekPlan ?? upcomingWeekPlan}
              lastExpiredPlan={lastExpiredPlan}
              t={t}
              isSnapshotMode
            />
          </ViewShot>
        </View>
      ) : null}

      {/* 全屏大图预览弹窗（带完整拍摄时间戳） */}
      <Modal
        visible={!!zoomMeal}
        transparent
        animationType="fade"
        onRequestClose={() => setZoomMeal(null)}
      >
        <Pressable style={styles.zoomBackdrop} onPress={() => setZoomMeal(null)}>
          {zoomMeal ? (
            <View style={styles.zoomCard}>
              <Image
                source={{ uri: zoomMeal.localUri }}
                style={styles.zoomImage}
                resizeMode="contain"
              />
              <View style={styles.zoomMeta}>
                <Text style={styles.zoomTimestamp}>
                  ⏱ {formatFullTimestamp(zoomMeal.takenAt, timeFormat)}
                </Text>
                {zoomMeal.note ? <Text style={styles.zoomNote}>{zoomMeal.note}</Text> : null}
              </View>
            </View>
          ) : null}
        </Pressable>
      </Modal>

      <MealPhotoModal
        visible={!!pendingPhotoUri}
        previewUri={pendingPhotoUri}
        timestampText={formatFullTimestamp(pendingCapturedAt, timeFormat)}
        albumName={state.settings.albumName}
        albumHint={t.settings.albumNameLabel}
        placeholder={t.today.photoNotePlaceholder}
        saveLabel={t.today.saveMealBtn}
        cancelLabel={t.common.cancel}
        onCancel={() => setPendingPhotoUri(null)}
        onConfirm={handleSaveMeal}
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
    gap: 14,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subtitle: {
    fontSize: 13,
    color: Theme.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  lockChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  lockChipActive: {
    backgroundColor: Theme.successLight,
  },
  lockChipWarn: {
    backgroundColor: Theme.warningLight,
  },
  lockChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  lockChipTextActive: {
    color: Theme.success,
  },
  lockChipTextWarn: {
    color: Theme.warning,
  },
  toastBanner: {
    backgroundColor: '#000000',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  setupCard: {
    backgroundColor: Theme.card,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1.5,
    borderColor: '#09090B',
    alignItems: 'center',
    gap: 10,
  },
  setupEmoji: {
    fontSize: 40,
  },
  setupTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: Theme.text,
    textAlign: 'center',
  },
  setupDesc: {
    fontSize: 13,
    color: Theme.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 14,
  },
  weightSection: {
    gap: 8,
  },
  weightRow: {
    flexDirection: 'row',
    gap: 10,
  },
  weightBox: {
    flex: 1,
    backgroundColor: Theme.card,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 6,
  },
  weightBoxLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textSecondary,
  },
  weightLockedVal: {
    fontSize: 16,
    fontWeight: '600',
    color: Theme.text,
  },
  weightUnitSmall: {
    fontSize: 11,
    fontWeight: '600',
    color: Theme.textSecondary,
  },
  weightDisabledText: {
    fontSize: 12,
    fontWeight: '600',
    color: Theme.textMuted,
    paddingVertical: 4,
  },
  weightMiniForm: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  weightMiniInput: {
    flex: 1,
    minWidth: 0,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 13,
    fontWeight: '700',
    color: Theme.text,
  },
  weightSaveBtn: {
    backgroundColor: Theme.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  weightSaveText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  weightLastTipBar: {
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  weightLastTipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
    textAlign: 'center',
  },
  statusTipBar: {
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  statusTipBarInfo: {
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  statusTipBarWarn: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statusTipText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  statusTipTextInfo: {
    color: Theme.textSecondary,
  },
  statusTipTextWarn: {
    color: '#DC2626',
  },
  animatedBtnWrap: {
    flex: 1,
    position: 'relative',
  },
  floatPlusText: {
    position: 'absolute',
    top: -12,
    alignSelf: 'center',
    fontSize: 14,
    fontWeight: '800',
    zIndex: 20,
  },
  floatPlusWater: {
    color: Theme.water,
  },
  floatPlusPoop: {
    color: '#92400E',
  },
  mealWeightTip: {
    backgroundColor: Theme.bg,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: Theme.border,
  },
  mealWeightTipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textSecondary,
  },
  timeRow: {
    flexDirection: 'row',
    backgroundColor: Theme.bg,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
  },
  timeBox: {
    flex: 1,
    alignItems: 'center',
  },
  timeDivider: {
    width: 1,
    height: 30,
    backgroundColor: Theme.border,
  },
  timeLabel: {
    fontSize: 12,
    color: Theme.textMuted,
    marginBottom: 4,
  },
  timeVal: {
    fontSize: 16,
    fontWeight: '600',
    color: Theme.text,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: Theme.primary,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    minWidth: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successBtn: {
    backgroundColor: Theme.success,
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 14,
    minWidth: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: Theme.primaryLight,
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: Theme.primaryDark,
    fontSize: 14,
    fontWeight: '700',
  },
  completedBox: {
    backgroundColor: Theme.successLight,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  completedText: {
    color: Theme.success,
    fontSize: 15,
    fontWeight: '600',
  },
  syncRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  outlineBtn: {
    flex: 1,
    minWidth: 140,
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    alignItems: 'center',
    backgroundColor: Theme.bg,
  },
  outlineBtnText: {
    color: Theme.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: Theme.text,
  },
  sectionSub: {
    fontSize: 12,
    color: Theme.textSecondary,
    marginTop: 2,
  },
  waterCountBig: {
    fontSize: 20,
    fontWeight: '600',
    color: Theme.water,
  },
  waterUnit: {
    fontSize: 12,
    fontWeight: '600',
  },
  waterBarTrack: {
    height: 10,
    backgroundColor: Theme.waterLight,
    borderRadius: 999,
    overflow: 'hidden',
  },
  waterBarFill: {
    height: '100%',
    backgroundColor: Theme.water,
    borderRadius: 999,
  },
  waterActions: {
    flexDirection: 'row',
    gap: 10,
  },
  waterMinusBtn: {
    width: 56,
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  waterMinusText: {
    color: Theme.textSecondary,
    fontWeight: '600',
    fontSize: 15,
  },
  waterPlusBtn: {
    flex: 1,
    backgroundColor: Theme.water,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  waterPlusText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  poopTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  poopEmojiBadge: {
    fontSize: 18,
  },
  poopDonePill: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  poopDonePillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#92400E',
  },
  poopCountBig: {
    fontSize: 18,
    fontWeight: '600',
    color: '#78350F',
  },
  poopPlusBtn: {
    flex: 1,
    backgroundColor: '#92400E',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
  },
  poopPlusBtnDone: {
    backgroundColor: '#78350F',
  },
  mealCountPill: {
    backgroundColor: Theme.primaryLight,
    color: Theme.primaryDark,
    fontWeight: '600',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  emptyBox: {
    paddingVertical: 20,
    paddingHorizontal: 12,
    backgroundColor: Theme.bg,
    borderRadius: 12,
    alignItems: 'center',
  },
  emptyText: {
    color: Theme.textMuted,
    fontSize: 13,
    textAlign: 'center',
  },
  mealList: {
    gap: 12,
  },
  mealCardLarge: {
    backgroundColor: Theme.bg,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Theme.border,
  },
  mealImageFrame: {
    position: 'relative',
    width: '100%',
    height: 210,
    backgroundColor: '#E4E4E7',
  },
  mealImageLarge: {
    width: '100%',
    height: '100%',
  },
  photoWatermark: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  photoWatermarkText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.4,
  },
  mealCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    gap: 10,
  },
  mealFooterLeft: {
    flex: 1,
    gap: 4,
  },
  mealTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  mealTime: {
    fontSize: 13,
    fontWeight: '600',
    color: Theme.text,
    fontVariant: ['tabular-nums'],
  },
  windowTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  inWindowTag: {
    backgroundColor: Theme.successLight,
  },
  outWindowTag: {
    backgroundColor: Theme.dangerLight,
  },
  windowTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inWindowTagText: {
    color: Theme.success,
  },
  outWindowTagText: {
    color: Theme.danger,
  },
  mealNote: {
    fontSize: 13,
    color: Theme.textSecondary,
  },
  albumSavedLine: {
    fontSize: 11,
    color: Theme.textMuted,
  },
  deleteTextBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#E4E4E7',
  },
  deleteTextBtnLabel: {
    fontSize: 11,
    color: Theme.textSecondary,
    fontWeight: '700',
  },
  deletedMealCard: {
    backgroundColor: Theme.bg,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#A1A1AA',
    gap: 6,
  },
  deletedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  deletedNoticeText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.textSecondary,
    fontVariant: ['tabular-nums'],
    flex: 1,
  },
  deletedNote: {
    fontSize: 12,
    color: Theme.textMuted,
  },
  offscreenHost: {
    position: 'absolute',
    left: -9999,
    top: 0,
    width: 400,
    opacity: 0.01,
  },
  offscreenCapture: {
    width: 400,
    padding: 16,
    backgroundColor: Theme.bg,
  },
  zoomBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.92)',
    justifyContent: 'center',
    padding: 16,
  },
  zoomCard: {
    width: '100%',
    alignItems: 'center',
    gap: 12,
  },
  zoomImage: {
    width: '100%',
    height: 420,
    borderRadius: 12,
  },
  zoomMeta: {
    alignItems: 'center',
    gap: 4,
  },
  zoomTimestamp: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  zoomNote: {
    color: '#D4D4D8',
    fontSize: 13,
  },
});

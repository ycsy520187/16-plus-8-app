import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { CountdownRing } from '@/src/components/CountdownRing';
import { MealPhotoModal } from '@/src/components/MealPhotoModal';
import { useApp } from '@/src/context/AppContext';
import { formatTemplate } from '@/src/i18n';
import { captureMealPhoto, pickMealPhotoFromLibrary } from '@/src/services/media';
import { Theme } from '@/src/theme';
import type { MealPhoto } from '@/src/types';
import {
  formatFullTimestamp,
  formatIsoTime,
  formatMinutes,
  getCycleDayNumber,
  getCycleRemainingDays,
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
    addMealPhoto,
    deleteMealPhoto,
    markMealPhotoMissing,
    triggerAlarmSync,
    syncCurrentWeekToSystemCalendar,
  } = useApp();

  const [pendingPhotoUri, setPendingPhotoUri] = useState<string | null>(null);
  const [pendingCapturedAt, setPendingCapturedAt] = useState<string>(() => new Date().toISOString());
  const [zoomMeal, setZoomMeal] = useState<MealPhoto | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const timeFormat = state.settings.timeFormat;
  const waterCups = todayRecord?.waterCups ?? 0;
  const waterGoal = state.settings.waterReminder.dailyGoalCups;
  const waterRatio = Math.min(1, waterCups / Math.max(1, waterGoal));
  const meals = todayRecord?.meals ?? [];

  const showToast = (msg: string) => {
    setBannerMsg(msg);
    setTimeout(() => {
      setBannerMsg((prev) => (prev === msg ? null : prev));
    }, 3500);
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
    liveStatus.phase === 'eating'
      ? t.today.remainingToEnd
      : liveStatus.phase === 'before_window'
        ? `${t.today.windowLabel}`
        : `${t.today.windowLabel}`;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {/* 顶部副标题与周锁定状态条 */}
      <View style={styles.topHeader}>
        <Text style={styles.subtitle}>{t.appSubtitle}</Text>
        <View style={[styles.lockChip, currentWeekPlan ? styles.lockChipActive : styles.lockChipWarn]}>
          <Text
            style={[
              styles.lockChipText,
              currentWeekPlan ? styles.lockChipTextActive : styles.lockChipTextWarn,
            ]}
          >
            {currentWeekPlan
              ? `🔒 ${formatTemplate(t.weekly.cycleDayProgress, { day: cycleDay })} · ${formatTemplate(
                  t.weekly.cycleRemainingTag,
                  { days: remainingDays }
                )}`
              : `⚠️ ${t.common.unlocked}`}
          </Text>
        </View>
      </View>

      {bannerMsg ? (
        <View style={styles.toastBanner}>
          <Text style={styles.toastText}>{bannerMsg}</Text>
        </View>
      ) : null}

      {/* 若当前没有进行中的 7 天周期，展示到期提醒 / 待开启预告 / 自定义开启引导 */}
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
                <Text style={styles.outlineBtnText}>📅 {t.calendar.syncSystemCalendarBtn}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.setupCard}>
            <Text style={styles.setupEmoji}>{lastExpiredPlan ? '📅' : '🔥'}</Text>
            <Text style={styles.setupTitle}>
              {lastExpiredPlan ? t.today.expiredNoticeTitle : t.today.needWeeklyPlanTitle}
            </Text>
            <Text style={styles.setupDesc}>
              {lastExpiredPlan
                ? formatTemplate(t.today.expiredNoticeDesc, {
                    startDate: lastExpiredPlan.weekStartDate,
                    endDate: lastExpiredPlan.weekEndDate,
                  })
                : t.today.needWeeklyPlanDesc}
            </Text>
            <Pressable
              style={styles.primaryBtn}
              onPress={() => router.push('/(tabs)/weekly')}
            >
              <Text style={styles.primaryBtnText}>{t.today.goSetWeeklyPlan}</Text>
            </Pressable>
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

          {/* 闹钟与整周系统日历快捷同步 */}
          <View style={styles.syncRow}>
            <Pressable style={styles.outlineBtn} onPress={handleSyncAlarm}>
              <Text style={styles.outlineBtnText}>⏰ {t.today.syncAlarmBtn}</Text>
            </Pressable>
            <Pressable style={styles.outlineBtn} onPress={handleSyncCalendar}>
              <Text style={styles.outlineBtnText}>📅 {t.calendar.syncSystemCalendarBtn}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* 喝水打卡卡片 */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>💧 {t.today.waterTitle}</Text>
            <Text style={styles.sectionSub}>{t.today.waterSubtitle}</Text>
          </View>
          <Text style={styles.waterCountBig}>
            {waterCups} / {waterGoal}
            <Text style={styles.waterUnit}> {t.common.cupsUnit}</Text>
          </Text>
        </View>

        <View style={styles.waterBarTrack}>
          <View style={[styles.waterBarFill, { width: `${Math.round(waterRatio * 100)}%` }]} />
        </View>

        <View style={styles.waterActions}>
          <Pressable
            style={styles.waterMinusBtn}
            onPress={() => addWaterCup(-1)}
            disabled={waterCups <= 0}
          >
            <Text style={styles.waterMinusText}>-1</Text>
          </Pressable>
          <Pressable style={styles.waterPlusBtn} onPress={() => addWaterCup(1)}>
            <Text style={styles.waterPlusText}>💧 {t.today.addWaterBtn}</Text>
          </Pressable>
        </View>
      </View>

      {/* 今日餐食拍照日志（纯本地，自动存入专属相册 + 时间戳水印 + 删除留痕） */}
      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sectionTitle}>📸 {t.today.mealLogTitle}</Text>
            <Text style={styles.sectionSub}>
              {t.today.mealLogHint}：{state.settings.albumName} · {t.today.localStorageBadge}
            </Text>
          </View>
          <Text style={styles.mealCountPill}>{meals.length}</Text>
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
        albumHint={t.today.mealLogHint}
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
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
    color: Theme.text,
  },
  sectionSub: {
    fontSize: 12,
    color: Theme.textSecondary,
    marginTop: 2,
  },
  waterCountBig: {
    fontSize: 20,
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
    fontSize: 14,
  },
  mealCountPill: {
    backgroundColor: Theme.primaryLight,
    color: Theme.primaryDark,
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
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
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  zoomNote: {
    color: '#D4D4D8',
    fontSize: 13,
  },
});

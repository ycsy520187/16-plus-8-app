import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useApp } from '@/src/context/AppContext';
import { LANGUAGE_OPTIONS } from '@/src/i18n';
import { Theme } from '@/src/theme';

const WARNING_OPTIONS = [60, 30, 15];
const WATER_INTERVAL_OPTIONS = [60, 90, 120];
const WATER_GOAL_OPTIONS = [6, 8, 10, 12];
const ALBUM_NAME_PRESETS = ['16+8', '必瘦5斤', '必须瘦10斤', '必瘦15斤'];

export default function SettingsScreen() {
  const {
    state,
    t,
    currentWeekPlan,
    upcomingWeekPlan,
    permissions,
    setLanguage,
    updateSettings,
    updateWaterReminder,
    triggerAlarmSync,
    triggerTestNotification,
    refreshPermissions,
    requestSinglePermission,
    resetAllData,
  } = useApp();

  const [feedback, setFeedback] = useState<string | null>(null);
  const [albumMenuOpen, setAlbumMenuOpen] = useState(false);
  const [albumCustomMode, setAlbumCustomMode] = useState(
    () => !ALBUM_NAME_PRESETS.includes(state.settings.albumName)
  );
  const settings = state.settings;
  const activeOrUpcomingPlan = currentWeekPlan ?? upcomingWeekPlan;

  const flashMsg = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2800);
  };

  const toggleWarningMinute = (m: number) => {
    const exists = settings.warningLeadMinutes.includes(m);
    const next = exists
      ? settings.warningLeadMinutes.filter((x) => x !== m)
      : [...settings.warningLeadMinutes, m].sort((a, b) => b - a);
    updateSettings({ warningLeadMinutes: next });
  };

  const handleSyncAlarm = async () => {
    if (!activeOrUpcomingPlan) {
      flashMsg(t.today.needWeeklyPlanTitle);
      return;
    }
    const res = await triggerAlarmSync('both', activeOrUpcomingPlan);
    if (!res) return;
    if (Platform.OS === 'web') {
      flashMsg(res.message);
      return;
    }
    Alert.alert(t.today.alarmSyncedTitle, res.message);
  };

  const handleSendTest = async () => {
    if (Platform.OS === 'web') {
      flashMsg(t.common.notAvailableWeb);
      return;
    }
    const ok = await triggerTestNotification();
    flashMsg(ok ? t.settings.testNotificationSent : t.common.denied);
  };

  const handlePermTap = async (kind: 'notifications' | 'camera' | 'mediaLibrary' | 'calendar') => {
    if (Platform.OS === 'web') {
      flashMsg(t.common.notAvailableWeb);
      return;
    }
    const ok = await requestSinglePermission(kind);
    if (!ok) {
      void Linking.openSettings();
    }
  };

  const handleReset = () => {
    if (Platform.OS === 'web') {
      void resetAllData();
      return;
    }
    Alert.alert(t.settings.resetConfirmTitle, t.settings.resetConfirmDesc, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.common.confirm,
        style: 'destructive',
        onPress: () => {
          void resetAllData();
        },
      },
    ]);
  };

  const permissionItems: {
    key: 'notifications' | 'camera' | 'mediaLibrary' | 'calendar';
    label: string;
    granted: boolean;
  }[] = [
    { key: 'notifications', label: t.settings.permNotification, granted: permissions.notifications },
    { key: 'camera', label: t.settings.permCamera, granted: permissions.camera },
    { key: 'mediaLibrary', label: t.settings.permMediaLibrary, granted: permissions.mediaLibrary },
    { key: 'calendar', label: t.settings.permCalendar, granted: permissions.calendar },
  ];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {feedback ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{feedback}</Text>
        </View>
      ) : null}

      {/* 四国语言选择 */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>🌐 {t.settings.languageSection}</Text>
        <View style={styles.langGrid}>
          {LANGUAGE_OPTIONS.map((item) => {
            const active = settings.language === item.code;
            return (
              <Pressable
                key={item.code}
                style={[styles.langChip, active && styles.langChipActive]}
                onPress={() => setLanguage(item.code)}
              >
                <Text style={[styles.langText, active && styles.langTextActive]}>
                  {item.nativeLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 进食倒计时通知与闹钟同步 */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>⏰ {t.settings.eatingAlertSection}</Text>

        <View style={styles.switchRow}>
          <Text style={styles.rowLabel}>{t.settings.enableEatingNotif}</Text>
          <Switch
            value={settings.eatingNotificationsEnabled}
            onValueChange={(v) => updateSettings({ eatingNotificationsEnabled: v })}
            trackColor={{ true: Theme.primary }}
          />
        </View>

        <Text style={styles.subTitle}>{t.settings.warningMinutesLabel}</Text>
        <View style={styles.rowGap}>
          {WARNING_OPTIONS.map((min) => {
            const active = settings.warningLeadMinutes.includes(min);
            return (
              <Pressable
                key={min}
                style={[styles.pillBtn, active && styles.pillBtnActive]}
                onPress={() => toggleWarningMinute(min)}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  -{min} {t.common.minutesUnit}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.rowLabel}>{t.settings.syncSystemAlarm}</Text>
          <Switch
            value={settings.alarmSyncEnabled}
            onValueChange={(v) => updateSettings({ alarmSyncEnabled: v })}
            trackColor={{ true: Theme.primary }}
          />
        </View>

        <View style={styles.rowGap}>
          <Pressable style={[styles.secondaryBtn, { flex: 1 }]} onPress={() => void handleSyncAlarm()}>
            <Text style={styles.secondaryBtnText}>⏰ {t.today.syncAlarmBtn}</Text>
          </Pressable>
          <Pressable style={styles.segBtn} onPress={() => void handleSendTest()}>
            <Text style={styles.segText}>🔔 {t.settings.testNotificationBtn}</Text>
          </Pressable>
        </View>
      </View>

      {/* 喝水提醒 */}
      <View style={styles.card}>
        <View style={styles.switchRow}>
          <Text style={styles.sectionTitle}>💧 {t.settings.waterSection}</Text>
          <Switch
            value={settings.waterReminder.enabled}
            onValueChange={(v) => updateWaterReminder({ enabled: v })}
            trackColor={{ true: Theme.water }}
          />
        </View>

        <Text style={styles.rowDesc}>{t.settings.waterRangeLabel}</Text>

        <Text style={styles.subTitle}>{t.settings.waterIntervalLabel}</Text>
        <View style={styles.rowGap}>
          {WATER_INTERVAL_OPTIONS.map((iv) => {
            const active = settings.waterReminder.intervalMinutes === iv;
            return (
              <Pressable
                key={iv}
                style={[styles.pillBtn, active && styles.waterPillActive]}
                onPress={() => updateWaterReminder({ intervalMinutes: iv })}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {iv} {t.common.minutesUnit}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.subTitle}>{t.settings.waterGoalLabel}</Text>
        <View style={styles.rowGap}>
          {WATER_GOAL_OPTIONS.map((cups) => {
            const active = settings.waterReminder.dailyGoalCups === cups;
            return (
              <Pressable
                key={cups}
                style={[styles.pillBtn, active && styles.waterPillActive]}
                onPress={() => updateWaterReminder({ dailyGoalCups: cups })}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {cups} {t.common.cupsUnit}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* 专属相册与系统日历同步 */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>📁 {t.settings.albumNameLabel}</Text>
        <Pressable
          style={styles.dropdownTrigger}
          onPress={() => setAlbumMenuOpen((prev) => !prev)}
        >
          <Text style={styles.dropdownValue}>{settings.albumName || '16+8'}</Text>
          <Text style={styles.dropdownArrow}>{albumMenuOpen ? '▴' : '▾'}</Text>
        </Pressable>

        {albumMenuOpen ? (
          <View style={styles.dropdownMenu}>
            {ALBUM_NAME_PRESETS.map((preset) => {
              const active = !albumCustomMode && settings.albumName === preset;
              return (
                <Pressable
                  key={preset}
                  style={[styles.dropdownItem, active && styles.dropdownItemActive]}
                  onPress={() => {
                    setAlbumCustomMode(false);
                    updateSettings({ albumName: preset });
                    setAlbumMenuOpen(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, active && styles.dropdownItemTextActive]}>
                    {preset}
                  </Text>
                  {active ? <Text style={styles.dropdownCheck}>✓</Text> : null}
                </Pressable>
              );
            })}
            <Pressable
              style={[styles.dropdownItem, albumCustomMode && styles.dropdownItemActive]}
              onPress={() => {
                setAlbumCustomMode(true);
                setAlbumMenuOpen(false);
              }}
            >
              <Text
                style={[
                  styles.dropdownItemText,
                  albumCustomMode && styles.dropdownItemTextActive,
                ]}
              >
                ✏️ {t.settings.albumCustomOption}
              </Text>
              {albumCustomMode ? <Text style={styles.dropdownCheck}>✓</Text> : null}
            </Pressable>
          </View>
        ) : null}

        {albumCustomMode ? (
          <TextInput
            value={settings.albumName}
            onChangeText={(text) => updateSettings({ albumName: text })}
            placeholder="16+8"
            placeholderTextColor={Theme.textMuted}
            style={styles.input}
            maxLength={32}
          />
        ) : null}

        <View style={styles.switchRow}>
          <Text style={styles.rowLabel}>{t.settings.saveToAlbumToggle}</Text>
          <Switch
            value={settings.saveToDedicatedAlbum}
            onValueChange={(v) => updateSettings({ saveToDedicatedAlbum: v })}
            trackColor={{ true: Theme.primary }}
          />
        </View>

        <View style={styles.switchRow}>
          <Text style={styles.rowLabel}>{t.settings.calendarSyncToggle}</Text>
          <Switch
            value={settings.calendarSyncEnabled}
            onValueChange={(v) => updateSettings({ calendarSyncEnabled: v })}
            trackColor={{ true: Theme.primary }}
          />
        </View>
      </View>

      {/* 系统权限中心 */}
      <View style={styles.card}>
        <View style={styles.permHeader}>
          <Text style={styles.sectionTitle}>🛡️ {t.settings.permissionsSection}</Text>
          <Pressable onPress={() => void refreshPermissions()}>
            <Text style={styles.refreshLink}>{t.settings.refreshPermissions}</Text>
          </Pressable>
        </View>

        {permissionItems.map((item) => (
          <Pressable
            key={item.key}
            style={styles.permRow}
            onPress={() => void handlePermTap(item.key)}
          >
            <Text style={styles.permLabel}>{item.label}</Text>
            <View style={[styles.permBadge, item.granted ? styles.permOk : styles.permNo]}>
              <Text style={[styles.permBadgeText, item.granted ? styles.permOkText : styles.permNoText]}>
                {item.granted ? t.common.granted : t.common.denied}
              </Text>
            </View>
          </Pressable>
        ))}

        {Platform.OS === 'android' ? (
          <Pressable style={styles.permRow} onPress={() => void handleSyncAlarm()}>
            <Text style={styles.permLabel}>{t.settings.permAlarm}</Text>
            <View style={[styles.permBadge, permissions.alarmGranted ? styles.permOk : styles.permNo]}>
              <Text
                style={[
                  styles.permBadgeText,
                  permissions.alarmGranted ? styles.permOkText : styles.permNoText,
                ]}
              >
                {permissions.alarmLabel}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>

      {/* 关于与清空本地数据 */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ℹ️ {t.settings.aboutSection}</Text>
        <Text style={styles.aboutText}>{t.settings.aboutDesc}</Text>
        <Pressable style={styles.dangerBtn} onPress={handleReset}>
          <Text style={styles.dangerBtnText}>{t.settings.resetAllBtn}</Text>
        </Pressable>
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
    paddingBottom: 36,
    gap: 14,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  toast: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    padding: 12,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  card: {
    backgroundColor: Theme.card,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: Theme.border,
    gap: 12,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Theme.text,
  },
  subTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.textSecondary,
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langChip: {
    width: '47.5%',
    flexGrow: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  langText: {
    fontSize: 14,
    fontWeight: '700',
    color: Theme.text,
  },
  langTextActive: {
    color: '#FFFFFF',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  segText: {
    fontSize: 13,
    fontWeight: '700',
    color: Theme.text,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.text,
    flex: 1,
  },
  rowDesc: {
    fontSize: 12,
    color: Theme.textMuted,
    marginTop: 2,
    lineHeight: 17,
  },
  pillBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Theme.bg,
    borderWidth: 1,
    borderColor: Theme.border,
    alignItems: 'center',
  },
  pillBtnActive: {
    backgroundColor: Theme.primary,
    borderColor: Theme.primary,
  },
  waterPillActive: {
    backgroundColor: Theme.water,
    borderColor: Theme.water,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: Theme.text,
  },
  pillTextActive: {
    color: '#FFFFFF',
  },
  primaryBtn: {
    backgroundColor: Theme.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: Theme.primaryLight,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: Theme.primaryDark,
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Theme.text,
    backgroundColor: Theme.bg,
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: Theme.bg,
  },
  dropdownValue: {
    fontSize: 15,
    fontWeight: '700',
    color: Theme.text,
  },
  dropdownArrow: {
    fontSize: 14,
    color: Theme.textSecondary,
    fontWeight: '700',
  },
  dropdownMenu: {
    borderWidth: 1,
    borderColor: Theme.border,
    borderRadius: 12,
    backgroundColor: Theme.card,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Theme.border,
  },
  dropdownItemActive: {
    backgroundColor: Theme.bg,
  },
  dropdownItemText: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.text,
  },
  dropdownItemTextActive: {
    fontWeight: '600',
  },
  dropdownCheck: {
    fontSize: 14,
    fontWeight: '600',
    color: Theme.primary,
  },
  permHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  refreshLink: {
    fontSize: 12,
    color: Theme.primary,
    fontWeight: '700',
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Theme.bg,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 8,
  },
  permLabel: {
    fontSize: 13,
    color: Theme.text,
    fontWeight: '600',
    flex: 1,
  },
  permBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  permOk: {
    backgroundColor: Theme.successLight,
  },
  permNo: {
    backgroundColor: Theme.warningLight,
  },
  permBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  permOkText: {
    color: Theme.success,
  },
  permNoText: {
    color: Theme.warning,
  },
  aboutText: {
    fontSize: 12,
    color: Theme.textSecondary,
    lineHeight: 19,
  },
  dangerBtn: {
    backgroundColor: Theme.dangerLight,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  dangerBtnText: {
    color: Theme.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});

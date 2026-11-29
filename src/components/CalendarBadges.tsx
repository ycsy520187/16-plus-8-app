import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';

import type { DailyRecord, WeeklyPlan } from '@/src/types';

export interface DayBadgeState {
  hasRedScarf: boolean;
  hasFlower: boolean;
  hasCertificate: boolean;
  isAllMet: boolean;
}

/** 判定某天是否「全部达标」：16+8 今日达标 + 喝水达标 + 噗噗达标 */
export function isDayAllGoalsMet(
  rec: DailyRecord | undefined,
  waterGoal: number
): boolean {
  if (!rec) return false;
  return !!rec.completed && rec.waterCups >= Math.max(1, waterGoal) && (rec.poopCount ?? 0) >= 1;
}

/**
 * 计算某天在日历/详情中的徽章状态：
 * - 未达标：什么都不做
 * - 当日（未过今晚 12 点）达标：给红领巾（大日历 + 详情左上角同款红领巾织带）；若全部达标再标一朵小红花并颁今日奖状
 * - 过晚上 12 点后（dateKey < todayKey）：红领巾自动消除，升级为当日奖状在上方大日历显现；全部达标保留小红花
 */
export function getDayBadgeState(
  dateKey: string,
  todayKey: string,
  rec: DailyRecord | undefined,
  waterGoal: number
): DayBadgeState {
  if (!rec || !rec.completed) {
    return {
      hasRedScarf: false,
      hasFlower: false,
      hasCertificate: false,
      isAllMet: false,
    };
  }

  const isPast = dateKey < todayKey;
  const isToday = dateKey === todayKey;
  const isAllMet = isDayAllGoalsMet(rec, waterGoal);

  if (isPast) {
    return {
      hasRedScarf: false,
      hasFlower: isAllMet,
      hasCertificate: true,
      isAllMet,
    };
  }

  if (isToday) {
    return {
      hasRedScarf: true,
      hasFlower: isAllMet,
      hasCertificate: isAllMet,
      isAllMet,
    };
  }

  return {
    hasRedScarf: true,
    hasFlower: isAllMet,
    hasCertificate: isAllMet,
    isAllMet,
  };
}

/** 统计收集的奖状总次数（可限定某个周期） */
export function countCollectedCertificates(
  dailyRecords: Record<string, DailyRecord>,
  todayKey: string,
  waterGoal: number,
  plan?: WeeklyPlan
): number {
  let count = 0;
  for (const rec of Object.values(dailyRecords)) {
    if (plan) {
      const inPlan =
        rec.weekId === plan.weekId ||
        (rec.date >= plan.weekStartDate && rec.date <= plan.weekEndDate);
      if (!inPlan) continue;
    }
    const badge = getDayBadgeState(rec.date, todayKey, rec, waterGoal);
    if (badge.hasCertificate) {
      count += 1;
    }
  }
  return count;
}

/** 精致红领巾 SVG 图标 */
export function RedScarfIcon({ size = 14 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* 领口主三角 */}
      <Path d="M3 5 L21 5 L12 13 Z" fill="#DC2626" />
      {/* 左侧飘带 */}
      <Path d="M10.5 11.5 L6.5 21 L11 19 L12 13 Z" fill="#EF4444" />
      {/* 右侧飘带 */}
      <Path d="M13.5 11.5 L17.5 21 L13 19 L12 13 Z" fill="#B91C1C" />
      {/* 红领巾结 */}
      <Circle cx="12" cy="11.5" r="2.2" fill="#991B1B" />
    </Svg>
  );
}

/** 下方详情卡片左上角：同款红领巾斜角织带标记 */
export function RedScarfRibbonCorner({ label }: { label: string }) {
  return (
    <View style={styles.ribbonWrap} pointerEvents="none">
      <View style={styles.ribbonBand}>
        <RedScarfIcon size={11} />
        <Text style={styles.ribbonText} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** 精致五瓣小红花 SVG 图标 */
export function LittleRedFlowerIcon({ size = 14 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx="12" cy="6.2" r="4.2" fill="#EF4444" />
      <Circle cx="17.5" cy="10.2" r="4.2" fill="#DC2626" />
      <Circle cx="15.4" cy="16.8" r="4.2" fill="#EF4444" />
      <Circle cx="8.6" cy="16.8" r="4.2" fill="#DC2626" />
      <Circle cx="6.5" cy="10.2" r="4.2" fill="#EF4444" />
      <Circle cx="12" cy="12" r="3.4" fill="#FACC15" />
    </Svg>
  );
}

/** 迷你奖状 SVG 图标（用于过 12 点升级后在上方大日历中显现） */
export function CertificateMiniIcon({ size = 13 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x="3" y="4" width="18" height="14" rx="2.5" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.8" />
      <Path d="M7 9 H17 M7 12.5 H13.5" stroke="#B45309" strokeWidth="1.5" strokeLinecap="round" />
      <Circle cx="16.5" cy="15.5" r="3" fill="#DC2626" />
      <Polygon points="15.2,17.8 14.4,22 16.5,20.6 18.6,22 17.8,17.8" fill="#EF4444" />
    </Svg>
  );
}

interface CertificateBannerProps {
  title: string;
  subtitle: string;
  dateKey: string;
  collectedCount: number;
  countLabel: string;
  resetHint: string;
  onPress?: () => void;
}

/** 上方大日历内显现的今日专属奖状横幅（过 24:00 自动清空） */
export function TodayCertificateBanner({
  title,
  subtitle,
  dateKey,
  collectedCount,
  countLabel,
  resetHint,
  onPress,
}: CertificateBannerProps) {
  return (
    <Pressable style={styles.certBanner} onPress={onPress}>
      <View style={styles.certBannerInner}>
        <View style={styles.certBannerTop}>
          <View style={styles.certBannerTitleRow}>
            <LittleRedFlowerIcon size={18} />
            <Text style={styles.certBannerTitle}>{title}</Text>
            <View style={styles.certDatePill}>
              <Text style={styles.certDatePillText}>{dateKey}</Text>
            </View>
          </View>
          <View style={styles.certCountPill}>
            <CertificateMiniIcon size={13} />
            <Text style={styles.certCountPillText}>
              {countLabel} ×{collectedCount}
            </Text>
          </View>
        </View>
        <Text style={styles.certBannerSub}>{subtitle}</Text>
        <Text style={styles.certBannerHint}>{resetHint}</Text>
      </View>
    </Pressable>
  );
}

interface CertificateModalProps {
  visible: boolean;
  title: string;
  dateKey: string;
  body: string;
  collectedCount: number;
  countLabel: string;
  closeLabel: string;
  onClose: () => void;
}

/** 点击奖状后弹出的完整奖状弹窗 */
export function CertificateModal({
  visible,
  title,
  dateKey,
  body,
  collectedCount,
  countLabel,
  closeLabel,
  onClose,
}: CertificateModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.modalBackdrop} onPress={onClose}>
        <Pressable style={styles.modalOuter} onPress={() => {}}>
          <View style={styles.modalFrame}>
            <View style={styles.modalTopIcons}>
              <LittleRedFlowerIcon size={28} />
              <CertificateMiniIcon size={28} />
              <LittleRedFlowerIcon size={28} />
            </View>
            <Text style={styles.modalTitle}>{title}</Text>
            <Text style={styles.modalDate}>{dateKey}</Text>
            <Text style={styles.modalBody}>{body}</Text>
            <View style={styles.modalStampRow}>
              <View style={styles.modalCountBadge}>
                <Text style={styles.modalCountText}>
                  🏅 {countLabel} ×{collectedCount}
                </Text>
              </View>
              <View style={styles.modalSeal}>
                <Text style={styles.modalSealText}>16+8</Text>
              </View>
            </View>
            <Pressable style={styles.modalCloseBtn} onPress={onClose}>
              <Text style={styles.modalCloseText}>{closeLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  ribbonWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 84,
    height: 84,
    overflow: 'hidden',
    borderTopLeftRadius: 18,
    zIndex: 10,
  },
  ribbonBand: {
    position: 'absolute',
    top: 14,
    left: -24,
    width: 104,
    paddingVertical: 3,
    backgroundColor: '#DC2626',
    transform: [{ rotate: '-45deg' }],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    shadowColor: '#991B1B',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  ribbonText: {
    color: '#FEF2F2',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  certBanner: {
    marginBottom: 12,
    borderRadius: 14,
    padding: 3,
    backgroundColor: '#DC2626',
  },
  certBannerInner: {
    borderRadius: 11,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 4,
  },
  certBannerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  certBannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  certBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#B91C1C',
  },
  certDatePill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  certDatePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#991B1B',
  },
  certCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  certCountPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  certBannerSub: {
    fontSize: 12,
    fontWeight: '700',
    color: '#78350F',
    lineHeight: 17,
  },
  certBannerHint: {
    fontSize: 10,
    fontWeight: '600',
    color: '#B45309',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalOuter: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    padding: 6,
    backgroundColor: '#DC2626',
  },
  modalFrame: {
    borderRadius: 15,
    backgroundColor: '#FFFBEB',
    borderWidth: 2,
    borderColor: '#F59E0B',
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  modalTopIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#B91C1C',
    letterSpacing: 4,
  },
  modalDate: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  modalBody: {
    fontSize: 14,
    fontWeight: '700',
    color: '#451A03',
    textAlign: 'center',
    lineHeight: 22,
    marginVertical: 4,
  },
  modalStampRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  modalCountBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  modalCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#991B1B',
  },
  modalSeal: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-12deg' }],
  },
  modalSealText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#DC2626',
  },
  modalCloseBtn: {
    marginTop: 8,
    backgroundColor: '#B91C1C',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 28,
  },
  modalCloseText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});

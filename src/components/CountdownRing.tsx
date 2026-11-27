import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Theme } from '@/src/theme';
import type { WindowPhase } from '@/src/types';
import { formatDurationHMS } from '@/src/utils/time';

interface CountdownRingProps {
  phase: WindowPhase;
  progress: number;
  remainingSeconds: number;
  phaseTitle: string;
  subLabel: string;
  windowRangeText: string;
}

export function CountdownRing({
  phase,
  progress,
  remainingSeconds,
  phaseTitle,
  subLabel,
  windowRangeText,
}: CountdownRingProps) {
  const { width } = useWindowDimensions();
  // 自适应 320px 极小屏至大屏/平板
  const size = Math.round(Math.min(236, Math.max(192, width - 96)));
  const strokeWidth = Math.round(size * 0.068);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const strokeDashoffset = circumference * (1 - clamped);
  const timerFontSize = Math.round(size * 0.144);

  const ringColor =
    phase === 'eating'
      ? Theme.primary
      : phase === 'before_window'
        ? Theme.water
        : Theme.success;

  const trackColor =
    phase === 'eating'
      ? Theme.primaryLight
      : phase === 'before_window'
        ? Theme.waterLight
        : Theme.successLight;

  return (
    <View style={styles.wrapper}>
      <View style={[styles.ringContainer, { width: size, height: size }]}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={ringColor}
            strokeWidth={strokeWidth}
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="none"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </Svg>
        <View style={[styles.centerContent, { maxWidth: size - strokeWidth * 2.6 }]}>
          <Text
            style={[styles.phaseText, { color: ringColor }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {phaseTitle}
          </Text>
          <Text
            style={[styles.timerText, { fontSize: timerFontSize }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {formatDurationHMS(remainingSeconds)}
          </Text>
          <Text
            style={styles.subLabel}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={1.2}
          >
            {subLabel}
          </Text>
          <View style={[styles.pill, { backgroundColor: trackColor }]}>
            <Text
              style={[styles.pillText, { color: ringColor }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {windowRangeText}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  phaseText: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
    textAlign: 'center',
  },
  timerText: {
    fontWeight: '800',
    color: Theme.text,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.8,
  },
  subLabel: {
    fontSize: 11,
    color: Theme.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  pill: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});

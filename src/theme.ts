import { Platform } from 'react-native';

/**
 * 16+8 极简黑白主题色板与统一无衬线字体（Monochrome Swiss Style）
 */
export const AppFontFamily = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default:
    '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif',
});

export const Theme = {
  fontFamily: AppFontFamily,
  bg: '#F7F7F7',
  card: '#FFFFFF',
  cardSoft: '#F1F1F2',
  border: '#E4E4E7',
  text: '#09090B',
  textSecondary: '#52525B',
  textMuted: '#A1A1AA',
  primary: '#09090B',
  primaryLight: '#F4F4F5',
  primaryDark: '#000000',
  water: '#27272A',
  waterLight: '#E4E4E7',
  success: '#18181B',
  successLight: '#E4E4E7',
  danger: '#3F3F46',
  dangerLight: '#F4F4F5',
  warning: '#27272A',
  warningLight: '#F4F4F5',
};

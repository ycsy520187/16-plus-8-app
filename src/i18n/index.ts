import * as Localization from 'expo-localization';
import type { SupportedLanguage } from '@/src/types';
import { enUS } from './en-US';
import { jaJP } from './ja-JP';
import { koKR } from './ko-KR';
import { zhCN, type TranslationDict } from './zh-CN';

export type { TranslationDict };

export const TRANSLATIONS: Record<SupportedLanguage, TranslationDict> = {
  'zh-CN': zhCN,
  'en-US': enUS,
  'ja-JP': jaJP,
  'ko-KR': koKR,
};

export const LANGUAGE_OPTIONS: { code: SupportedLanguage; label: string; nativeLabel: string }[] = [
  { code: 'zh-CN', label: '中文', nativeLabel: '简体中文' },
  { code: 'en-US', label: 'English (US)', nativeLabel: 'English (US)' },
  { code: 'ja-JP', label: '日本語', nativeLabel: '日本語' },
  { code: 'ko-KR', label: '한국어', nativeLabel: '한국어' },
];

/** 自动根据手机系统语言选择默认语言（默认兜底简体中文） */
export function detectDeviceLanguage(): SupportedLanguage {
  try {
    const locales = Localization.getLocales();
    const first = locales?.[0];
    const langCode = (first?.languageCode || '').toLowerCase();
    if (langCode.startsWith('zh')) return 'zh-CN';
    if (langCode.startsWith('ja')) return 'ja-JP';
    if (langCode.startsWith('ko')) return 'ko-KR';
    if (langCode.startsWith('en')) return 'en-US';
  } catch {
    // Web 或受限环境下兜底
  }
  return 'zh-CN';
}

export function getTranslation(lang: SupportedLanguage): TranslationDict {
  return TRANSLATIONS[lang] ?? zhCN;
}

export function formatTemplate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(params[key] ?? ''));
}

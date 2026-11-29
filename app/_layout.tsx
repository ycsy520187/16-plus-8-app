import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppProvider } from '@/src/context/AppContext';
import { AppFontFamily, Theme } from '@/src/theme';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

const LightAppTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Theme.primary,
    background: Theme.bg,
    card: Theme.card,
    text: Theme.text,
    border: Theme.border,
  },
  fonts: {
    regular: { fontFamily: AppFontFamily ?? 'System', fontWeight: '400' as const },
    medium: { fontFamily: AppFontFamily ?? 'System', fontWeight: '500' as const },
    bold: { fontFamily: AppFontFamily ?? 'System', fontWeight: '600' as const },
    heavy: { fontFamily: AppFontFamily ?? 'System', fontWeight: '700' as const },
  },
};

export default function RootLayout() {
  useEffect(() => {
    void SplashScreen.hideAsync();
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const styleId = 'app-unified-font-style';
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
          html, body, input, textarea, button, select, div, span {
            font-family: ${AppFontFamily} !important;
            -webkit-font-smoothing: antialiased;
            font-variant-numeric: tabular-nums;
          }
        `;
        document.head.appendChild(style);
      }
    }
  }, []);

  return (
    <SafeAreaProvider>
      <AppProvider>
        <ThemeProvider value={LightAppTheme}>
          <StatusBar style="dark" />
          <Stack>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          </Stack>
        </ThemeProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}

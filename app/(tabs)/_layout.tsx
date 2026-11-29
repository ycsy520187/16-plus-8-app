import { Tabs } from 'expo-router';
import React from 'react';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/src/context/AppContext';
import { Theme } from '@/src/theme';

function TabEmoji({ emoji, focused }: { emoji: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{emoji}</Text>;
}

export default function TabLayout() {
  const { t } = useApp();
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 6);

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Theme.primary,
        tabBarInactiveTintColor: Theme.textMuted,
        tabBarStyle: {
          backgroundColor: Theme.card,
          borderTopColor: Theme.border,
          height: 56 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 6,
        },
        headerStyle: {
          backgroundColor: Theme.card,
        },
        headerTitleStyle: {
          color: Theme.text,
          fontWeight: '600',
          fontSize: 18,
        },
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t.tabs.today,
          headerTitle: t.appName,
          tabBarIcon: ({ focused }) => <TabEmoji emoji="⏱️" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="weekly"
        options={{
          title: t.tabs.weekly,
          headerTitle: t.weekly.title,
          tabBarIcon: ({ focused }) => <TabEmoji emoji="🔒" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: t.tabs.calendar,
          headerTitle: t.calendar.title,
          tabBarIcon: ({ focused }) => <TabEmoji emoji="📅" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t.tabs.settings,
          headerTitle: t.settings.title,
          tabBarIcon: ({ focused }) => <TabEmoji emoji="⚙️" focused={focused} />,
        }}
      />
    </Tabs>
  );
}

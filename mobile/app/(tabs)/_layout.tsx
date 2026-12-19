import React from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/shared/theme';
import { Icon } from '@/shared/ui';

type TabIcon = 'home' | 'ambulance' | 'hospital' | 'list';

const TABS: { name: string; title: string; icon: TabIcon }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'crew', title: 'Crew', icon: 'ambulance' },
  { name: 'hospital', title: 'Hospital', icon: 'hospital' },
  { name: 'evidence', title: 'Evidence', icon: 'list' },
];

export default function TabsLayout() {
  const { colors, fonts, type, size } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          height: size.bottomTab + insets.bottom,
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
        },
        tabBarLabelStyle: { fontFamily: fonts.bodyMedium, fontSize: type.caption.size },
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarAccessibilityLabel: t.title,
            tabBarIcon: ({ color }) => <Icon name={t.icon} size={24} color={typeof color === 'string' ? color : colors.primary} />,
          }}
        />
      ))}
    </Tabs>
  );
}

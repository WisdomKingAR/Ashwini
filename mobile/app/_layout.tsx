import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useAppFonts, useTheme } from '@/shared/theme';
import { Loading } from '@/shared/ui';

function Shell() {
  const { mode } = useTheme();
  const [loaded, error] = useAppFonts();
  if (!loaded && !error) return <Loading label="Loading ASHWINI" />;
  return (
    <>
      <StatusBar style={mode === 'night' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }} />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <Shell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

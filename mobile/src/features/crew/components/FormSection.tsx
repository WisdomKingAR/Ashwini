import React from 'react';
import { View } from 'react-native';
import { Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';

export function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space['2'], marginTop: space['4'] }}>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  const { space } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>{children}</View>;
}

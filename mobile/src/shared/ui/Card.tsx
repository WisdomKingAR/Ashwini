import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { pressed as pressedStyle, raised, useTheme } from '../theme';
import { tapHaptic } from './haptics';

export type CardTone = 'default' | 'ready' | 'alert' | 'caution';
export type CardProps = {
  children: React.ReactNode;
  tone?: CardTone;
  onPress?: () => void;
};

export function Card({ children, tone = 'default', onPress }: CardProps) {
  const { colors, radius, space } = useTheme();
  const tint: Record<CardTone, string> = {
    default: colors.surface,
    ready: colors.readyTint,
    alert: colors.alertTint,
    caution: colors.cautionTint,
  };
  const style = {
    backgroundColor: tint[tone],
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: space['4'],
  };
  if (!onPress) return <View style={[styles.base, style, raised('mid')]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [styles.base, style, pressed ? pressedStyle() : raised('mid')]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({ base: { borderWidth: 1 } });

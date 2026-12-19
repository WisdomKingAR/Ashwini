import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { Button } from './Button';
import { Icon } from './Icon';
import { Text } from './Text';

export type EmptyStateProps = { title: string; body?: string; actionLabel?: string; onAction?: () => void };
export type ErrorStateProps = { message: string; onRetry?: () => void };
export type LoadingProps = { label?: string };

export function EmptyState({ title, body, actionLabel, onAction }: EmptyStateProps) {
  const { space } = useTheme();
  return (
    <View style={[styles.center, { padding: space['5'], gap: space['3'] }]}>
      <Icon name="list" size={32} />
      <Text variant="heading" align="center">{title}</Text>
      {body ? <Text tone="muted" align="center">{body}</Text> : null}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" /> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const { space, colors } = useTheme();
  return (
    <View accessibilityRole="alert" style={[styles.center, { padding: space['5'], gap: space['3'] }]}>
      <Icon name="alert" size={32} color={colors.alertText} />
      <Text variant="heading" align="center">Something went wrong</Text>
      <Text tone="muted" align="center">{message}</Text>
      {onRetry ? <Button label="Try again" icon="refresh" onPress={onRetry} variant="secondary" /> : null}
    </View>
  );
}

export function Loading({ label = 'Loading' }: LoadingProps) {
  const { colors, space } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      style={[styles.center, { padding: space['5'], gap: space['3'] }]}
    >
      <ActivityIndicator color={colors.primary} size="large" />
      <Text tone="muted">{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });

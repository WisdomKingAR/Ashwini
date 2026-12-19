import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme';
import { Icon, IconName } from './Icon';
import { Text } from './Text';

export type BannerTone = 'alert' | 'caution' | 'info' | 'ready';
export type BannerProps = { tone: BannerTone; title: string; body?: string; icon?: IconName };

const DEFAULT_ICON: Record<BannerTone, IconName> = { alert: 'alert', caution: 'info', info: 'info', ready: 'check' };

export function Banner({ tone, title, body, icon }: BannerProps) {
  const { colors, radius, space } = useTheme();
  const map = {
    alert: { bg: colors.alertTint, fg: colors.alertText },
    caution: { bg: colors.cautionTint, fg: colors.cautionText },
    info: { bg: colors.surfaceSunken, fg: colors.primary },
    ready: { bg: colors.readyTint, fg: colors.readyText },
  }[tone];
  return (
    <View
      accessible
      accessibilityRole={tone === 'alert' ? 'alert' : undefined}
      accessibilityLabel={body ? `${title}. ${body}` : title}
      style={[styles.row, { backgroundColor: map.bg, borderRadius: radius.card, padding: space['3'], gap: space['3'] }]}
    >
      <Icon name={icon ?? DEFAULT_ICON[tone]} size={20} color={map.fg} />
      <View style={styles.text}>
        <Text variant="label" weight="bold" tone={tone === 'info' ? 'primary' : tone}>
          {title}
        </Text>
        {body ? <Text variant="caption" tone="default">{body}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  text: { flex: 1 },
});

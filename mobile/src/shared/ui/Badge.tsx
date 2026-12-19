import React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';
import { raised, useTheme } from '../theme';
import { Icon, IconName } from './Icon';

export type BadgeTone = 'ready' | 'alert' | 'caution' | 'primary' | 'neutral';
export type BadgeProps = { label: string; tone?: BadgeTone; icon?: IconName };

export function Badge({ label, tone = 'neutral', icon }: BadgeProps) {
  const { colors, fonts, type, radius, space } = useTheme();
  const map: Record<BadgeTone, { bg: string; fg: string }> = {
    ready: { bg: colors.readyTint, fg: colors.readyText },
    alert: { bg: colors.alertTint, fg: colors.alertText },
    caution: { bg: colors.cautionTint, fg: colors.cautionText },
    primary: { bg: colors.surface, fg: colors.primary },
    neutral: { bg: colors.surface, fg: colors.text },
  };
  const { bg, fg } = map[tone];
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={[
        styles.base,
        raised('low'),
        { backgroundColor: bg, borderWidth: 1, borderColor: colors.line, borderRadius: radius.chip, paddingHorizontal: space['3'], paddingVertical: space['1'], gap: space['1'] },
      ]}
    >
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <RNText style={{ fontFamily: fonts.bodyMedium, fontSize: type.caption.size, lineHeight: type.caption.lineHeight, color: fg }}>
        {label}
      </RNText>
    </View>
  );
}

const styles = StyleSheet.create({ base: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' } });

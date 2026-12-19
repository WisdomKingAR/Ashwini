import React from 'react';
import { Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { inset, raised, useTheme } from '../theme';
import { Icon, IconName } from './Icon';
import { tapHaptic } from './haptics';

export type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
};

export function Chip({ label, selected, onPress, icon }: ChipProps) {
  const { colors, fonts, type, radius, size, space } = useTheme();
  const foreground = selected ? colors.primary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        tapHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size.minTouch,
          borderRadius: radius.chip,
          paddingHorizontal: space['4'],
          // Unselected: raised. Selected or held: pressed in, with teal text and a check icon.
          backgroundColor: selected || pressed ? colors.surfaceSunken : colors.surface,
          borderColor: selected ? colors.primary : colors.inputBorder,
          transform: selected || pressed ? [{ translateY: 1 }] : undefined,
        },
        selected || pressed ? inset() : raised('low'),
      ]}
    >
      <View style={[styles.row, { gap: space['2'] }]}>
        {selected ? <Icon name="check" size={18} color={foreground} /> : icon ? <Icon name={icon} size={18} color={foreground} /> : null}
        <RNText
          style={{
            fontFamily: selected ? fonts.bodyBold : fonts.bodyMedium,
            fontSize: type.label.size,
            lineHeight: type.label.lineHeight,
            color: foreground,
          }}
        >
          {label}
        </RNText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
});

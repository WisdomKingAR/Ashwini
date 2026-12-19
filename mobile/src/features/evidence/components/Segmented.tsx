import React from 'react';
import { Pressable, Text as RNText, View } from 'react-native';
import { inset, raised, useTheme } from '@/shared/theme';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
};

export function Segmented<T extends string>({ options, value, onChange }: Props<T>) {
  const { colors, fonts, type, radius, size, space } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        { flexDirection: 'row', borderRadius: radius.control, backgroundColor: colors.surfaceSunken, borderWidth: 1, borderColor: colors.line, padding: space['1'], gap: space['1'] },
        inset(),
      ]}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.value)}
            style={[
              {
                flex: 1,
                minHeight: size.minTouch - 8,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: radius.control - 2,
                backgroundColor: selected ? colors.surface : 'transparent',
                borderWidth: 1,
                borderColor: selected ? colors.line : 'transparent',
              },
              selected ? raised('low') : null,
            ]}
          >
            <RNText
              style={{
                color: selected ? colors.primary : colors.text,
                fontFamily: selected ? fonts.bodyBold : fonts.bodyMedium,
                fontSize: type.label.size,
              }}
            >
              {o.label}
            </RNText>
          </Pressable>
        );
      })}
    </View>
  );
}

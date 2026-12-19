import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text as RNText, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { TOP_HIGHLIGHT, inset, pressed as pressedStyle, raised, useTheme } from '../theme';
import { Icon, IconName } from './Icon';
import { tapHaptic } from './haptics';

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'quiet';
  tone?: 'primary' | 'ready' | 'alert';
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  accessibilityLabel?: string;
};

const DISABLED_OPACITY = 0.45;
const HIGHLIGHT_INSET = 6;

export function Button({
  label,
  onPress,
  variant = 'primary',
  tone = 'primary',
  icon,
  disabled = false,
  loading = false,
  fullWidth = false,
  accessibilityLabel,
}: ButtonProps) {
  const { colors, fonts, type, radius, size, space } = useTheme();

  const toneFill = tone === 'ready' ? colors.ready : tone === 'alert' ? colors.alert : colors.primary;
  const toneDeep = tone === 'primary' ? colors.primaryBottom : toneFill;
  const toneTop = tone === 'primary' ? colors.primaryTop : toneFill;
  const toneOn = tone === 'ready' ? colors.onReady : tone === 'alert' ? colors.onAlert : colors.onPrimary;
  const toneText = tone === 'ready' ? colors.readyText : tone === 'alert' ? colors.alertText : colors.primary;

  const foreground = variant === 'primary' ? toneOn : toneText;
  const inactive = disabled || loading;
  const minHeight = variant === 'primary' ? size.primaryButton : size.minTouch;

  const content = (
    <View style={[styles.row, { gap: space['2'], paddingHorizontal: space['4'], minHeight }]}>
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : icon ? (
        <Icon name={icon} size={20} color={foreground} />
      ) : null}
      <RNText
        style={{
          fontFamily: fonts.bodyBold,
          fontSize: type.body.size,
          lineHeight: type.body.lineHeight,
          color: foreground,
          textAlign: 'center',
        }}
      >
        {label}
      </RNText>
    </View>
  );

  return (
    <View style={[fullWidth ? styles.full : styles.auto, { opacity: disabled ? DISABLED_OPACITY : 1 }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ disabled: inactive, busy: loading }}
        disabled={inactive}
        onPress={() => {
          tapHaptic();
          onPress();
        }}
        style={({ pressed }) => {
          const shape = { minWidth: size.minTouch, minHeight, borderRadius: radius.control };
          if (variant === 'primary') {
            // Pressed: the gradient gives way to a flat deep fill with an inset shadow, and the button sinks 1px.
            return [shape, pressed ? { backgroundColor: toneDeep, ...pressedStyle() } : { backgroundColor: toneFill, ...raised('mid') }];
          }
          if (variant === 'secondary') {
            return [
              shape,
              styles.hairline,
              { borderColor: colors.inputBorder, backgroundColor: colors.surface },
              pressed ? { ...inset(), backgroundColor: colors.surfaceSunken, transform: [{ translateY: 1 }] } : raised('low'),
            ];
          }
          return [shape, { backgroundColor: pressed ? colors.surfaceSunken : 'transparent' }];
        }}
      >
        {({ pressed }) =>
          variant === 'primary' ? (
            <View style={[styles.clip, { borderRadius: radius.control }]}>
              {pressed ? null : (
                <>
                  <LinearGradient
                    colors={[toneTop, toneDeep]}
                    start={{ x: 0.5, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <View
                    pointerEvents="none"
                    style={[styles.topLine, { left: HIGHLIGHT_INSET, right: HIGHLIGHT_INSET, backgroundColor: TOP_HIGHLIGHT }]}
                  />
                </>
              )}
              {content}
            </View>
          ) : (
            content
          )
        }
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  full: { alignSelf: 'stretch' },
  auto: { alignSelf: 'flex-start' },
  hairline: { borderWidth: 1 },
  clip: { overflow: 'hidden' },
  topLine: { position: 'absolute', top: 1, height: 1 },
});

import React from 'react';
import { Text as RNText, TextStyle } from 'react-native';
import { useTheme } from '../theme';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
export type TextTone = 'default' | 'muted' | 'primary' | 'ready' | 'alert' | 'caution';
export type TextWeight = 'regular' | 'medium' | 'bold';

export type TextProps = {
  variant?: TextVariant;
  tone?: TextTone;
  weight?: TextWeight;
  align?: TextStyle['textAlign'];
  children: React.ReactNode;
  numberOfLines?: number;
};

const HEADING_VARIANTS: TextVariant[] = ['display', 'title', 'heading'];

export function Text({
  variant = 'body',
  tone = 'default',
  weight,
  align,
  children,
  numberOfLines,
}: TextProps) {
  const { colors, fonts, type } = useTheme();
  const isHeading = HEADING_VARIANTS.includes(variant);
  const resolvedWeight: TextWeight = weight ?? (isHeading ? 'bold' : variant === 'label' ? 'medium' : 'regular');

  let fontFamily: string;
  if (isHeading) {
    fontFamily = resolvedWeight === 'bold' ? fonts.heading : fonts.headingSemi;
  } else if (resolvedWeight === 'bold') {
    fontFamily = fonts.bodyBold;
  } else if (resolvedWeight === 'medium') {
    fontFamily = fonts.bodyMedium;
  } else {
    fontFamily = fonts.body;
  }

  const toneColor: Record<TextTone, string> = {
    default: colors.text,
    muted: colors.textMuted,
    primary: colors.primary,
    ready: colors.readyText,
    alert: colors.alertText,
    caution: colors.cautionText,
  };

  const t = type[variant];
  return (
    <RNText
      numberOfLines={numberOfLines}
      accessibilityRole={isHeading ? 'header' : undefined}
      style={{
        fontFamily,
        fontSize: t.size,
        lineHeight: t.lineHeight,
        color: toneColor[tone],
        textAlign: align,
      }}
    >
      {children}
    </RNText>
  );
}

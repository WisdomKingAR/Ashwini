import React from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';
import { useTheme } from '../theme';
import { Text } from './Text';

export type Evidence = 'stated' | 'partial' | 'not_found';
export type EvidenceMarkProps = { evidence: Evidence; showLabel?: boolean };

const SYMBOL: Record<Evidence, string> = { stated: '●', partial: '◐', not_found: '○' };
const LABEL: Record<Evidence, string> = { stated: 'Stated', partial: 'Partial', not_found: 'Not found' };

export function EvidenceMark({ evidence, showLabel = false }: EvidenceMarkProps) {
  const { colors, fonts, type, space } = useTheme();
  const color =
    evidence === 'stated' ? colors.readyText : evidence === 'partial' ? colors.cautionText : colors.textMuted;
  return (
    <View
      accessible
      accessibilityLabel={`Evidence: ${LABEL[evidence]}`}
      style={[styles.row, { gap: space['1'] }]}
    >
      <RNText style={{ color, fontSize: type.body.size, fontFamily: fonts.bodyBold }}>{SYMBOL[evidence]}</RNText>
      {showLabel ? (
        <Text variant="caption" tone="muted">
          {LABEL[evidence]}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });

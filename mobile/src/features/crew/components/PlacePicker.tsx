import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, Button } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Origin, OriginPreset } from '@/shared/api';

type Props = {
  presets: OriginPreset[];
  origins: Origin[];
  selectedId: string | null;
  onSelect: (originId: string) => void;
};

function Row({ title, subtitle, selected, onPress }: { title: string; subtitle?: string; selected: boolean; onPress: () => void }) {
  const { colors, radius, size, space } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: size.minTouch + 8,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space['3'],
        padding: space['3'],
        borderRadius: radius.control,
        borderWidth: selected ? 2 : 1.5,
        borderColor: selected ? colors.primary : colors.inputBorder,
        backgroundColor: selected ? colors.surfaceSunken : colors.surface,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Icon name={selected ? 'check' : 'map'} size={22} color={selected ? colors.primary : colors.textMuted} />
      <View style={{ flex: 1 }}>
        <Text variant="body" weight="medium">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function PlacePicker({ presets, origins, selectedId, onSelect }: Props) {
  const { space } = useTheme();
  const [more, setMore] = useState(false);
  const presetIds = new Set(presets.map((p) => p.origin_id));
  const others = origins.filter((o) => !presetIds.has(o.id));
  return (
    <View style={{ gap: space['2'] }}>
      {presets.map((p) => (
        <Row key={p.id} title={p.label} subtitle={p.note} selected={selectedId === p.origin_id} onPress={() => onSelect(p.origin_id)} />
      ))}
      <Button
        variant="quiet"
        label={more ? 'Hide other places' : `More places (${others.length})`}
        onPress={() => setMore((m) => !m)}
      />
      {more
        ? others.map((o) => (
            <Row
              key={o.id}
              title={o.label ?? `${o.lat.toFixed(3)}, ${o.lon.toFixed(3)}`}
              subtitle={o.label ? `${o.lat.toFixed(3)}, ${o.lon.toFixed(3)}` : 'Point on the road network'}
              selected={selectedId === o.id}
              onPress={() => onSelect(o.id)}
            />
          ))
        : null}
    </View>
  );
}

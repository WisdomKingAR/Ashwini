import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Icon, Text, Button } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Hospital, Origin, OriginPreset } from '@/shared/api';
import type { LiveLocation } from '../hooks/useLiveLocation';

/** "far hospital example. Nearest data point to ..." becomes "Far hospital example". */
const plainNote = (note: string) => {
  const first = note.split('. ')[0];
  return first.charAt(0).toUpperCase() + first.slice(1);
};

/** Name an unlabelled road point by the closest hospital instead of showing coordinates. */
const describe = (o: Origin, hospitals: Hospital[]) => {
  let best: { name: string; km: number } | null = null;
  for (const h of hospitals) {
    const km = Math.hypot(h.lat - o.lat, (h.lon - o.lon) * Math.cos((o.lat * Math.PI) / 180)) * 111;
    if (!best || km < best.km) best = { name: h.name, km };
  }
  return best ? `${best.km.toFixed(1)} km from ${best.name}` : 'Point on the road network';
};

type Props = {
  presets: OriginPreset[];
  origins: Origin[];
  hospitals: Hospital[];
  selectedId: string | null;
  onSelect: (originId: string) => void;
  location: LiveLocation;
  onUseLocation: () => void;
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

export function PlacePicker({ presets, origins, hospitals, selectedId, onSelect, location, onUseLocation }: Props) {
  const { space } = useTheme();
  const [more, setMore] = useState(false);
  const presetIds = new Set(presets.map((p) => p.origin_id));
  const others = origins.filter((o) => !presetIds.has(o.id));
  return (
    <View style={{ gap: space['2'] }}>
      <Row
        title="Use my location"
        subtitle={location.busy ? 'Finding you' : (location.message ?? 'Your coordinates stay on this phone')}
        selected={location.live}
        onPress={onUseLocation}
      />
      {presets.map((p) => (
        <Row key={p.id} title={p.label} subtitle={plainNote(p.note)} selected={!location.live && selectedId === p.origin_id} onPress={() => onSelect(p.origin_id)} />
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
              title={o.label ?? describe(o, hospitals)}
              selected={!location.live && selectedId === o.id}
              onPress={() => onSelect(o.id)}
            />
          ))
        : null}
    </View>
  );
}

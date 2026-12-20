import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Hospital, MatchResult, MoreCapable, Origin } from '@/shared/api';
import { mapHtml } from './mapHtml';
import { SchematicMap } from './SchematicMap';
import { StreetMapFrame } from './StreetMapFrame';

type Props = {
  hospitals: Hospital[];
  origin: Origin;
  results: MatchResult[];
  more?: MoreCapable[];
  stabiliseId?: string | null;
};

const HEIGHT = 420;
const LOAD_LIMIT_MS = 12000;

const directionsUrl = (from: Origin, to: Hospital) =>
  `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lon}&destination=${to.lat},${to.lon}&travelmode=driving`;

/** Real street map with directions in Google Maps. Falls back to the offline sketch if tiles cannot load. */
export function MapView({ hospitals, origin, results, more = [], stabiliseId }: Props) {
  const { colors, space, radius } = useTheme();
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const top = hospitals.find((h) => h.id === results[0]?.hospital_id);
  const via = stabiliseId ? hospitals.find((h) => h.id === stabiliseId) : undefined;

  const html = useMemo(() => {
    const rank = new Map([...results, ...more].map((r) => [r.hospital_id, r.rank]));
    return mapHtml(
      {
        origin: { lat: origin.lat, lon: origin.lon },
        hospitals: hospitals.map((h) => ({ lat: h.lat, lon: h.lon, name: h.name, rank: rank.get(h.id) })),
        via: via ? { lat: via.lat, lon: via.lon, name: via.name } : null,
      },
      { ready: colors.ready, muted: colors.textMuted, alert: colors.alert, primary: colors.primary },
    );
  }, [hospitals, origin, results, more, via, colors]);

  const onMessage = useCallback((m: string) => setState(m === 'map-ready' ? 'ready' : 'failed'), []);
  useEffect(() => {
    if (state !== 'loading') return;
    const t = setTimeout(() => setState('failed'), LOAD_LIMIT_MS);
    return () => clearTimeout(t);
  }, [state]);

  return (
    <View style={{ gap: space['3'] }}>
      {state === 'failed' ? (
        <>
          <Text variant="caption" tone="muted">Street map could not load. Showing the offline sketch.</Text>
          <SchematicMap
            hospitals={hospitals.filter((h) => results.some((r) => r.hospital_id === h.id))}
            origin={origin}
            results={results}
          />
        </>
      ) : (
        <>
          <View style={{ height: HEIGHT, borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' }}>
            <StreetMapFrame html={html} height={HEIGHT} onMessage={onMessage} />
          </View>
          <Text variant="caption" tone="muted">
            Green numbers can take the case, grey dots are not ranked for this case. Tap a dot for its name. The line is a road route from
            the public OSRM server. Times on the cards are simulated and do not use live traffic.
          </Text>
        </>
      )}
      {via ? (
        <Button label={`Directions to ${via.name}`} icon="route" fullWidth onPress={() => Linking.openURL(directionsUrl(origin, via))} />
      ) : null}
      {top ? (
        <Button
          label={`Directions to ${top.name}`}
          icon="route"
          variant={via ? 'secondary' : undefined}
          fullWidth
          onPress={() => Linking.openURL(directionsUrl(origin, top))}
        />
      ) : null}
    </View>
  );
}

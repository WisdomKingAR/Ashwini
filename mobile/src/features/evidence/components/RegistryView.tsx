import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Linking from 'expo-linking';
import { Banner, Button, Card, EvidenceMark, Icon, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { SERVICE_NAME, type Hospital, type ServiceKey } from '@/shared/api';

const ORDER: ServiceKey[] = ['er', 'trauma', 'cath', 'neuro'];
const SHORT: Record<ServiceKey, string> = { er: 'ER', trauma: 'Trauma', cath: 'Cath lab', neuro: 'Neuro' };

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

const detail = (text: string, found: boolean) =>
  found ? text.replace(/^(stated|partial)\s*:\s*/i, '') : 'Not confirmed on the pages we read.';

function Row({ h }: { h: Hospital }) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <View style={{ gap: space['3'] }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${h.name}, ${open ? 'hide' : 'show'} details`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen((v) => !v)}
          style={{ gap: space['2'] }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space['2'] }}>
            <View style={{ flex: 1 }}>
              <Text variant="heading">{h.name}</Text>
              <Text variant="caption" tone="muted">{`${h.area}, ${h.owner}${h.evidence_level.startsWith('web check:') ? ', web check, not phoned' : ''}`}</Text>
            </View>
            <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
              <Icon name="chevron-right" size={20} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['3'] }}>
            {ORDER.map((s) => (
              <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: space['1'] }}>
                <Text variant="caption">{SHORT[s]}</Text>
                <EvidenceMark evidence={h.services[s].evidence} />
              </View>
            ))}
          </View>
        </Pressable>
        {open ? (
          <View style={{ gap: space['2'] }}>
            <Text variant="caption" tone="muted">
              {h.mcgm_beds > 0 ? `${h.mcgm_beds} beds (MCGM register)` : 'Beds not in the MCGM register'}
            </Text>
            {ORDER.map((s) => (
              <View key={s}>
                <Text variant="label">{SERVICE_NAME[s]}</Text>
                <Text variant="caption" tone="muted">
                  {detail(h.services[s].text, h.services[s].evidence !== 'not_found')}
                </Text>
              </View>
            ))}
            {h.source_urls.map((u, i) => (
              <Button
                key={u}
                variant="quiet"
                icon="route"
                label={`Source ${i + 1}: ${host(u)}`}
                accessibilityLabel={`Open source ${host(u)} for ${h.name}`}
                onPress={() => Linking.openURL(u)}
              />
            ))}
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export function RegistryView({ hospitals, offline }: { hospitals: Hospital[]; offline: boolean }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space['3'] }}>
      {offline ? (
        <Banner tone="info" title="Showing saved registry" body="The server is not reachable. This is the copy bundled with the app." />
      ) : null}
      <Text variant="caption" tone="muted">
        {`${hospitals.length} hospitals. ● stated, ◐ partial, ○ not confirmed. Tap a hospital to see its sources.`}
      </Text>
      {hospitals.map((h) => (
        <Row key={h.id} h={h} />
      ))}
    </View>
  );
}

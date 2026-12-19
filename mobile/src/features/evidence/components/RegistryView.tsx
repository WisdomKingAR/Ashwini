import React from 'react';
import { View } from 'react-native';
import * as Linking from 'expo-linking';
import { Banner, Button, Card, EvidenceMark, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { SERVICE_NAME, type Hospital, type ServiceKey } from '@/shared/api';

const ORDER: ServiceKey[] = ['er', 'trauma', 'cath', 'neuro'];

function host(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function RegistryView({ hospitals, offline }: { hospitals: Hospital[]; offline: boolean }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space['3'] }}>
      {offline ? (
        <Banner tone="info" title="Showing saved registry" body="The server is not reachable. This is the copy bundled with the app." />
      ) : null}
      <Text variant="caption" tone="muted">
        {'Each service is tagged by evidence: ● stated, ◐ partial, ○ not found. Not found means we could not confirm it, not that it is absent.'}
      </Text>
      {hospitals.map((h) => (
        <Card key={h.id}>
          <View style={{ gap: space['2'] }}>
            <Text variant="heading">{h.name}</Text>
            <Text variant="caption" tone="muted">{`${h.area}, ${h.owner}, ${h.mcgm_beds > 0 ? h.mcgm_beds + ' beds (MCGM register)' : 'beds not in the MCGM register'}`}</Text>
            {ORDER.map((s) => (
              <View key={s} style={{ gap: space['1'] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="label">{SERVICE_NAME[s]}</Text>
                  <EvidenceMark evidence={h.services[s].evidence} showLabel />
                </View>
                <Text variant="caption" tone="muted">{h.services[s].text}</Text>
              </View>
            ))}
            {h.notes ? <Text variant="caption">{h.notes}</Text> : null}
            {h.source_urls.map((u) => (
              <Button
                key={u}
                variant="quiet"
                icon="route"
                label={`Source: ${host(u)}`}
                accessibilityLabel={`Open source ${host(u)} for ${h.name}`}
                onPress={() => Linking.openURL(u)}
              />
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}

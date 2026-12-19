import React, { useState } from 'react';
import { View } from 'react-native';
import { EmptyState, ErrorState, Loading, Chip, Screen, SimulatedChip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { bundledRegistry, getHospitals, useRequest } from '@/shared/api';
import { useInbox } from './hooks/useInbox';
import { PrealertCard } from './components/PrealertCard';

export function HospitalScreen() {
  const { space } = useTheme();
  const registry = useRequest(async () => {
    try {
      return (await getHospitals()).hospitals;
    } catch {
      return bundledRegistry.hospitals;
    }
  });
  const hospitals = registry.data ?? bundledRegistry.hospitals;
  const [hospitalId, setHospitalId] = useState(hospitals[0].id);
  const inbox = useInbox(hospitalId);
  const hospital = hospitals.find((h) => h.id === hospitalId) ?? hospitals[0];

  return (
    <Screen scroll>
      <View style={{ gap: space['2'] }}>
        <Text variant="title">Hospital inbox</Text>
        <SimulatedChip label="Simulated pre-alerts" />
        <Text variant="caption" tone="muted">
          No names or phone numbers are shown or stored. Only condition, age band and arrival time.
        </Text>
      </View>

      <View style={{ marginTop: space['4'], gap: space['2'] }}>
        <Text variant="label" tone="muted">
          Hospital
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>
          {hospitals.map((h) => (
            <Chip key={h.id} label={h.name} selected={h.id === hospitalId} onPress={() => setHospitalId(h.id)} />
          ))}
        </View>
      </View>

      <View style={{ marginTop: space['5'], gap: space['3'] }}>
        {inbox.loading && inbox.items.length === 0 ? <Loading label="Checking for pre-alerts" /> : null}
        {inbox.error ? <ErrorState message={inbox.error} onRetry={inbox.reload} /> : null}
        {!inbox.loading && !inbox.error && inbox.items.length === 0 ? (
          <EmptyState
            title="No pre-alerts yet"
            body="Open the Crew tab, find hospitals for a case and send a pre-alert. It will appear here within a few seconds."
          />
        ) : null}
        {inbox.items.map((a) => (
          <PrealertCard
            key={a.id}
            alert={a}
            hospitalName={hospital.name}
            note={inbox.notes[a.id]}
            busy={inbox.replying === a.id}
            onReply={(d) => inbox.reply(a.id, d)}
          />
        ))}
      </View>
    </Screen>
  );
}

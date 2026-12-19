import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { EmptyState, ErrorState, Loading, Button, Card, Chip, Screen, SimulatedChip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { bundledRegistry, getHospitals, useRequest } from '@/shared/api';
import { getLastAlertHospital } from '@/shared/api/lastAlert';
import { useInbox } from './hooks/useInbox';
import { PrealertCard } from './components/PrealertCard';
import { DutyCard } from './components/DutyCard';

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
  const [picking, setPicking] = useState(false);
  const inbox = useInbox(hospitalId);

  // Open on the hospital that was just alerted, once per new alert.
  const followed = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      const last = getLastAlertHospital();
      if (last && last !== followed.current) {
        followed.current = last;
        setHospitalId(last);
      }
    }, []),
  );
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

      <View style={{ marginTop: space['4'] }}>
        <Card>
          <View style={{ gap: space['2'] }}>
            <Text variant="caption" tone="muted">You are answering as</Text>
            <Text variant="heading">{hospital.name}</Text>
            <Button label={picking ? 'Close' : 'Change hospital'} variant="secondary" onPress={() => setPicking((v) => !v)} />
            {picking ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>
                {hospitals.map((h) => (
                  <Chip
                    key={h.id}
                    label={h.name}
                    selected={h.id === hospitalId}
                    onPress={() => {
                      setHospitalId(h.id);
                      setPicking(false);
                    }}
                  />
                ))}
              </View>
            ) : null}
          </View>
        </Card>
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
        <DutyCard key={hospitalId} hospitalId={hospitalId} />
      </View>
    </Screen>
  );
}

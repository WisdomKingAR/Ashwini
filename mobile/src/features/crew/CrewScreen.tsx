import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, EmptyState, ErrorState, Loading, Screen, SimulatedChip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { CONDITIONS, PERIODS, type AgeBand, type Condition, type Period } from '@/shared/api';
import { AGE_BANDS, DEFAULT_AGE_BAND, type ViewMode } from './types';
import { useCrewData } from './hooks/useCrewData';
import { useMatchFlow } from './hooks/useMatchFlow';
import { ChipRow, FormSection } from './components/FormSection';
import { PlacePicker } from './components/PlacePicker';
import { ResultCard } from './components/ResultCard';
import { ExcludedList } from './components/ExcludedList';
import { ClockGateBanner } from './components/ClockGateBanner';
import { MapView } from './components/MapView';

export function CrewScreen() {
  const { space } = useTheme();
  const { origins, hospitals } = useCrewData();
  const flow = useMatchFlow();
  const [condition, setCondition] = useState<Condition>('heart_attack');
  const [period, setPeriod] = useState<Period>('peak');
  const [ageBand, setAgeBand] = useState<AgeBand>(DEFAULT_AGE_BAND);
  const [originId, setOriginId] = useState<string | null>(null);
  const [mode, setMode] = useState<ViewMode>('list');

  const originList = origins.data?.origins ?? [];
  const selectedOrigin = originList.find((o) => o.id === originId) ?? null;
  const ready = originId !== null && !flow.loading;

  if (origins.loading && !origins.data) {
    return (
      <Screen>
        <Loading label="Loading places" />
      </Screen>
    );
  }
  if (origins.error || !origins.data) {
    return (
      <Screen>
        <ErrorState message={origins.error ?? 'Could not load places.'} onRetry={origins.reload} />
      </Screen>
    );
  }

  const match = flow.result;
  return (
    <Screen scroll>
      <View style={{ gap: space['2'] }}>
        <Text variant="title">Find hospitals</Text>
        <SimulatedChip label="Simulated availability and traffic" />
        <Text variant="caption" tone="muted">
          Decision support only. The dispatcher decides.
        </Text>
      </View>

      <FormSection title="Condition">
        <ChipRow>
          {CONDITIONS.map((c) => (
            <Chip key={c.value} label={c.label} icon={c.icon} selected={condition === c.value} onPress={() => setCondition(c.value)} />
          ))}
        </ChipRow>
      </FormSection>

      <FormSection title="Where is the patient">
        <PlacePicker presets={origins.data.presets} origins={originList} selectedId={originId} onSelect={setOriginId} />
      </FormSection>

      <FormSection title="Time of day">
        <ChipRow>
          {PERIODS.map((p) => (
            <Chip key={p.value} label={p.label} selected={period === p.value} onPress={() => setPeriod(p.value)} />
          ))}
        </ChipRow>
      </FormSection>

      <FormSection title="Patient age band (sent with the pre-alert)">
        <ChipRow>
          {AGE_BANDS.map((a) => (
            <Chip key={a} label={a} selected={ageBand === a} onPress={() => setAgeBand(a)} />
          ))}
        </ChipRow>
      </FormSection>

      <View style={{ marginTop: space['5'], gap: space['2'] }}>
        <Button
          label="Find hospitals"
          icon="hospital"
          onPress={() => originId && flow.run(condition, originId, period)}
          disabled={!ready}
          loading={flow.loading}
          fullWidth
        />
        {originId === null ? (
          <Text variant="caption" tone="muted">
            Choose a place first.
          </Text>
        ) : null}
      </View>

      <View style={{ marginTop: space['5'], gap: space['3'] }}>
        {flow.loading ? <Loading label="Ranking hospitals" /> : null}
        {flow.error ? <ErrorState message={flow.error} onRetry={() => originId && flow.run(condition, originId, period)} /> : null}
        {match && !flow.loading ? (
          <>
            <ClockGateBanner match={match} />
            <ChipRow>
              <Chip label="List" icon="list" selected={mode === 'list'} onPress={() => setMode('list')} />
              <Chip label="Map" icon="map" selected={mode === 'map'} onPress={() => setMode('map')} />
            </ChipRow>
            {match.results.length === 0 ? (
              <EmptyState
                title="No listed hospital can take this case"
                body="No listed hospital has a registry claim for this service. Call the dispatcher."
              />
            ) : mode === 'map' && selectedOrigin ? (
              <MapView hospitals={hospitals} origin={selectedOrigin} results={match.results} />
            ) : (
              match.results.map((r) => (
                <ResultCard
                  key={r.hospital_id}
                  result={r}
                  sendState={flow.sendStates[r.hospital_id]}
                  onSend={() => originId && flow.sendPrealert(r, match.request.condition, originId, ageBand)}
                />
              ))
            )}
            <ExcludedList items={match.excluded} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

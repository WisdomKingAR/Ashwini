import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen, SimulatedChip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import {
  bundledRegistry,
  bundledSimulation,
  getHospitals,
  getSimulationSummary,
  useRequest,
} from '@/shared/api';
import { VIEWS, type EvidenceView } from './types';
import { Segmented } from './components/Segmented';
import { RegistryView } from './components/RegistryView';
import { LearnedView } from './components/LearnedView';
import { ResultsView } from './components/ResultsView';

/** Fetch live data, but fall back to the bundled copy when the API is unreachable. */
function useWithFallback<T>(loader: () => Promise<T>, fallback: T) {
  const req = useRequest(async () => {
    try {
      return { value: await loader(), offline: false };
    } catch {
      return { value: fallback, offline: true };
    }
  });
  return { value: req.data?.value ?? fallback, offline: req.data?.offline ?? false };
}

export function EvidenceScreen() {
  const { space } = useTheme();
  const [view, setView] = useState<EvidenceView>('registry');
  const registry = useWithFallback(async () => (await getHospitals()).hospitals, bundledRegistry.hospitals);
  const sim = useWithFallback(getSimulationSummary, bundledSimulation);

  return (
    <Screen scroll>
      <View style={{ gap: space['2'], marginBottom: space['4'] }}>
        <Text variant="title">Evidence</Text>
        <SimulatedChip label="Simulated results" />
      </View>
      <Segmented options={VIEWS} value={view} onChange={setView} />
      <View style={{ marginTop: space['4'] }}>
        {view === 'registry' ? (
          <RegistryView hospitals={registry.value} offline={registry.offline} />
        ) : null}
        {view === 'learned' ? <LearnedView /> : null}
        {view === 'results' ? (
          <ResultsView summary={sim.value} />
        ) : null}
      </View>
    </Screen>
  );
}

import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { Button, Card, EmptyState, ErrorState, Loading, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { SERVICE_NAME, getLedger, resetLedger, useRequest } from '@/shared/api';

export function LearnedView() {
  const { space } = useTheme();
  const ledger = useRequest(getLedger);
  const [resetting, setResetting] = useState(false);

  const doReset = async () => {
    setResetting(true);
    try {
      await resetLedger();
    } finally {
      setResetting(false);
      ledger.reload();
    }
  };
  const confirmReset = () =>
    Alert.alert('Reset demo?', 'This clears all learned beliefs and pre-alerts. It cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset demo', style: 'destructive', onPress: doReset },
    ]);

  if (ledger.loading && !ledger.data) return <Loading label="Loading learned beliefs" />;
  if (ledger.error) return <ErrorState message={ledger.error} onRetry={ledger.reload} />;
  const entries = ledger.data?.entries ?? [];
  return (
    <View style={{ gap: space['3'] }}>
      <Text variant="caption" tone="muted">
        Each accept or decline from a hospital moves ASHWINI's belief that the hospital offers that service. Simulated replies only.
      </Text>
      {entries.length === 0 ? (
        <EmptyState title="Nothing learned yet" body="Send a pre-alert from the Crew tab, then accept or decline it in the Hospital tab." />
      ) : (
        entries.map((e) => (
          <Card key={`${e.hospital_id}-${e.service}`}>
            <Text variant="heading">{e.name}</Text>
            <Text variant="body">{`${SERVICE_NAME[e.service]}: belief ${e.prior.toFixed(2)} to ${e.belief.toFixed(2)}`}</Text>
            <Text variant="caption" tone="muted">{`${e.accepts} accepted, ${e.declines} declined`}</Text>
          </Card>
        ))
      )}
      <Button variant="secondary" tone="alert" icon="refresh" label="Reset demo" onPress={confirmReset} loading={resetting} fullWidth />
    </View>
  );
}

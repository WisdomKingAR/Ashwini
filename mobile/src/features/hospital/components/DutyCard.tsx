import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Card, Chip, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { getDuty, setDuty, type DutyService, type DutyStatus } from '@/shared/api';

const SERVICES: { value: DutyService; label: string }[] = [
  { value: 'cath', label: 'Heart (cath lab)' },
  { value: 'neuro', label: 'Stroke (neurosurgery)' },
  { value: 'trauma', label: 'Injury (trauma)' },
  { value: 'er', label: 'Emergency room' },
];
const REFRESH_MS = 30000;

/** The hospital says which specialists are in right now. */
export function DutyCard({ hospitalId }: { hospitalId: string }) {
  const { space } = useTheme();
  const [statuses, setStatuses] = useState<DutyStatus[]>([]);
  const [error, setError] = useState<string | null>(null);
  const current = useRef(hospitalId);
  current.current = hospitalId;

  const load = useCallback(async () => {
    const id = hospitalId;
    try {
      const res = await getDuty(id);
      if (current.current !== id) return;
      setStatuses(res.statuses);
      setError(null);
    } catch {
      if (current.current === id) setError('Could not load specialist status.');
    }
  }, [hospitalId]);

  useEffect(() => {
    setStatuses([]);
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const set = async (service: DutyService, available: boolean) => {
    try {
      await setDuty({ hospital_id: hospitalId, service, available });
      await load();
    } catch {
      setError('Status not saved. Check the connection and try again.');
    }
  };

  return (
    <Card>
      <View style={{ gap: space['3'] }}>
        <View style={{ gap: space['1'] }}>
          <Text variant="heading">Specialist on duty</Text>
          <Text variant="caption" tone="muted">Each status expires after 2 hours. Crews see it on your card.</Text>
        </View>
        {SERVICES.map(({ value, label }) => {
          const s = statuses.find((x) => x.service === value);
          return (
            <View key={value} style={{ gap: space['2'] }}>
              <Text variant="label">{label}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>
                <Chip label="On duty" selected={s?.available === true} onPress={() => set(value, true)} />
                <Chip label="Not on duty" selected={s?.available === false} onPress={() => set(value, false)} />
              </View>
              <Text variant="caption" tone="muted">{s ? `Set ${Math.round(s.minutes_old)} min ago` : 'Not reported'}</Text>
            </View>
          );
        })}
        {error ? <Text variant="caption" tone="alert">{error}</Text> : null}
      </View>
    </Card>
  );
}

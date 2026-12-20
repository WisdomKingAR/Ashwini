import React, { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Chip } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Hospital, MatchResult, MoreCapable } from '@/shared/api';

type PickerProps = { hospitals: Hospital[]; selectedId: string | null; onSelect: (id: string | null) => void };

/** Optional: a private ambulance can say which hospital runs it, so any pull towards it is out in the open. */
export function OperatorPicker({ hospitals, selectedId, onSelect }: PickerProps) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = hospitals.find((h) => h.id === selectedId);
  const pick = (id: string | null) => {
    onSelect(id);
    setOpen(false);
  };
  return (
    <View style={{ gap: space['2'] }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>
        <Chip label="None or 108" selected={!chosen} onPress={() => pick(null)} />
        {(open ? hospitals.filter((h) => h.owner === 'Private') : chosen ? [chosen] : []).map((h) => (
          <Chip key={h.id} label={h.name} selected={h.id === selectedId} onPress={() => pick(h.id)} />
        ))}
      </View>
      <Button variant="quiet" label={open ? 'Hide private hospitals' : 'A private hospital'} onPress={() => setOpen((v) => !v)} />
    </View>
  );
}

const minutes = (r: MatchResult) => `${Math.round(r.time_typical_min)} min`;

/** States where the operator's own hospital stands. The list itself is never reordered or filtered. */
export function OperatorBanner({ name, hospitalId, results, more = [] }: { name: string; hospitalId: string; results: MatchResult[]; more?: MoreCapable[] }) {
  const lower = more.find((r) => r.hospital_id === hospitalId);
  const own = results.find((r) => r.hospital_id === hospitalId);
  const best = results[0];
  const body = !own
    ? lower
      ? `Rank ${lower.rank}, below the listed hospitals.`
      : 'No clear claim for this case.'
    : own === best
      ? `It is the top ranked choice, ${minutes(own)} away.`
      : `Rank ${own.rank}, ${minutes(own)}. Best is ${best.name}, ${minutes(best)}.`;
  return <Banner tone="info" title={`Ambulance's own hospital: ${name}`} body={body} />;
}

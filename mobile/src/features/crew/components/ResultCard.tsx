import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { Badge, Button, Card, Chip, EvidenceMark, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import { REASONS, type MatchResult, type PrealertReason } from '@/shared/api';
import type { ReplyState, SendState } from '../types';
import { ReplyStatus } from './ReplyStatus';

type Props = {
  result: MatchResult;
  best?: boolean;
  sendState?: SendState;
  replyState?: ReplyState;
  onSend: (reason?: PrealertReason) => void;
  /** True when this is not the best choice: one reason is picked before the alert goes. */
  needsReason?: boolean;
  /** True when the list has its own primary button, so the card button stays secondary. */
  quiet?: boolean;
  next?: { name: string; onPress: () => void };
  onRerank?: () => void;
  onRefused?: () => void;
  floodMode?: boolean;
  destination?: { lat: number; lon: number; evidence_level?: string };
};

// no origin: Google Maps starts from the phone's own location and applies its live traffic
export const navigateTo = (to: { lat: number; lon: number }) =>
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${to.lat},${to.lon}&travelmode=driving&dir_action=navigate`);

const SPECIALIST = { on_duty: 'Specialist on duty', off_duty: 'No specialist on duty now' } as const;

/** Flood, slow road and specialist lines. Fields the server does not send are left out. */
function RoadAndStaff({ result: { flood, slow_roads, specialist }, floodMode }: { result: MatchResult; floodMode?: boolean }) {
  const zones = flood?.zones.join(', ');
  return (
    <View>
      {floodMode && flood?.state === 'clear' ? <Text variant="caption" tone="muted">No known flood spot on the route</Text> : null}
      {floodMode && flood?.state === 'detour' ? <Text variant="caption" tone="caution">{`Detour around flooding at ${zones}`}</Text> : null}
      {floodMode && flood?.state === 'flooded_no_detour' ? (
        <Text variant="caption" tone="alert" weight="bold">{`Route is flooded at ${zones}. No detour found`}</Text>
      ) : null}
      {slow_roads?.length ? <Text variant="caption" tone="muted">{`Slow roads: ${slow_roads.join(', ')}`}</Text> : null}
      {specialist !== undefined ? (
        <Text variant="caption" tone={specialist === 'on_duty' ? 'ready' : specialist === 'off_duty' ? 'alert' : 'muted'}>
          {specialist ? SPECIALIST[specialist] : 'Specialist status not reported'}
        </Text>
      ) : null}
    </View>
  );
}

export function ResultCard({ result, best = false, sendState, replyState, onSend, onRerank, onRefused, floodMode, destination, needsReason, next, quiet }: Props) {
  const { space } = useTheme();
  const [asking, setAsking] = useState(false);
  const send = () => (needsReason ? setAsking(true) : onSend());
  const range = `${Math.round(result.time_typical_min)} to ${Math.round(result.time_slow_min)} min`;
  return (
    <Card tone={best && result.within_budget ? 'ready' : 'default'}>
      <View style={{ gap: space['2'] }}>
        {best ? <Text variant="label" tone="primary" weight="bold">Best choice</Text> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space['2'] }}>
          <View style={{ flex: 1 }}>
            <Text variant="heading">{`${result.rank}. ${result.name}`}</Text>
            <Text variant="caption" tone="muted">{`${result.area}, ${result.owner}`}</Text>
          </View>
          <Text variant="heading">{range}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space['4'], alignItems: 'center' }}>
          <EvidenceMark evidence={result.evidence} showLabel />
          {destination?.evidence_level?.startsWith('web check:') ? (
            <Text variant="caption" tone="muted">Web check, not phoned</Text>
          ) : null}
          <Text variant="caption" tone={result.within_budget ? 'ready' : 'alert'} weight="bold">
            {result.within_budget ? 'Within time limit' : 'Over time limit'}
          </Text>
          {result.learned ? <Text variant="caption" tone="muted">Updated by hospital replies</Text> : null}
        </View>
        <RoadAndStaff result={result} floodMode={floodMode} />
        {asking ? (
          <View style={{ gap: space['2'] }}>
            <Text variant="label">Why this hospital?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'] }}>
              {REASONS.map((r) => (
                <Chip
                  key={r.value}
                  label={r.label}
                  selected={false}
                  onPress={() => {
                    setAsking(false);
                    onSend(r.value);
                  }}
                />
              ))}
            </View>
            <Button label="Do not send" variant="quiet" onPress={() => setAsking(false)} />
          </View>
        ) : replyState ? (
          <ReplyStatus state={replyState} onRerank={onRerank} onResend={send} onRefused={onRefused} next={next} />
        ) : sendState === 'sent' ? (
          <Badge label="Pre-alert sent" tone="ready" icon="check" />
        ) : (
          <Button
            label="Send pre-alert"
            icon="bell"
            variant={best && !quiet ? 'primary' : 'secondary'}
            onPress={send}
            loading={sendState === 'sending'}
            fullWidth
            accessibilityLabel={`Send pre-alert to ${result.name}`}
          />
        )}
        {destination && (replyState || sendState === 'sent') && replyState !== 'declined' && replyState !== 'cancelled' ? (
          <Button label="Navigate in Google Maps" icon="route" fullWidth onPress={() => navigateTo(destination)} />
        ) : null}
        {sendState === 'error' ? (
          <Text variant="caption" tone="alert">
            Pre-alert not sent. Check the connection and try again.
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

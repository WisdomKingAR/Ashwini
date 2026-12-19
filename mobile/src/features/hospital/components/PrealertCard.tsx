import React from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import {
  REASONS,
  SERVICE_CARE_LABEL,
  conditionLabel,
  type Decision,
  type Prealert,
} from '@/shared/api';
import type { ReplyNote } from '../types';

type Props = {
  alert: Prealert;
  hospitalName: string;
  note?: ReplyNote;
  busy: boolean;
  onReply: (decision: Decision) => void;
};

function timeReceived(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const minutesAgo = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));

export function PrealertCard({ alert, hospitalName, note, busy, onReply }: Props) {
  const { space } = useTheme();
  const pending = alert.status === 'pending';
  return (
    <Card>
      <View style={{ gap: space['2'] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="heading">{conditionLabel(alert.condition)}</Text>
          {alert.status === 'accepted' ? <Badge label="Accepted" tone="ready" icon="check" /> : null}
          {alert.status === 'declined' ? <Badge label="Declined" tone="alert" icon="cross" /> : null}
          {pending ? <Badge label="Waiting for reply" tone="caution" icon="clock" /> : null}
          {alert.status === 'cancelled' ? <Badge label="Cancelled" tone="neutral" icon="cross" /> : null}
        </View>
        <Text variant="body">{`Age band ${alert.age_band}. Arrives in about ${alert.eta_min} min.`}</Text>
        {alert.sent_to_many ? (
          <Text variant="caption" tone="caution">Sent to more than one hospital. The first to accept gets the patient.</Text>
        ) : null}
        {alert.status === 'cancelled' ? <Text variant="caption" tone="muted">The ambulance is going elsewhere.</Text> : null}
        {alert.reason ? (
          <Text variant="caption" tone="muted">{`Reason for choosing you: ${REASONS.find((r) => r.value === alert.reason)?.label}`}</Text>
        ) : null}
        {alert.eta_updated_at ? (
          <Text variant="caption" tone="primary">{`Arrival time updated ${minutesAgo(alert.eta_updated_at)} min ago`}</Text>
        ) : null}
        <Text variant="caption" tone="muted">{`Received ${timeReceived(alert.created_at)}. Simulated pre-alert.`}</Text>
        {pending ? (
          <View style={{ flexDirection: 'row', gap: space['2'] }}>
            <View style={{ flex: 1 }}>
              <Button label="Accept" tone="ready" icon="check" onPress={() => onReply('accept')} loading={busy} disabled={busy} fullWidth />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Decline" tone="alert" icon="cross" variant="secondary" onPress={() => onReply('decline')} disabled={busy} fullWidth />
            </View>
          </View>
        ) : null}
        {note ? (
          <Text variant="caption" tone="muted">
            {`Belief for ${SERVICE_CARE_LABEL[note.change.service]} at ${hospitalName}: ${note.change.belief_before.toFixed(2)} to ${note.change.belief_after.toFixed(2)} after ${note.decision === 'accept' ? 'an accept' : 'a decline'}`}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

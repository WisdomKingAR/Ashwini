import React from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { MatchResponse } from '@/shared/api';
import type { ReplyState, SendState } from '../types';
import { ReplyStatus } from './ReplyStatus';

type Props = {
  match: MatchResponse;
  sendState?: SendState;
  replyState?: ReplyState;
  onPrealertStabilise?: () => void;
  onRerank?: () => void;
};

const EVIDENCE_LABEL = { stated: 'stated', partial: 'partial', not_found: 'not found' } as const;

export function ClockGateBanner({ match, sendState, replyState, onPrealertStabilise, onRerank }: Props) {
  const { space } = useTheme();
  const g = match.clock_gate;
  if (!g.fires) return null;
  const caveat = 'The time limit is illustrative and not reviewed by a clinician. The dispatcher decides.';
  const er = g.stabilise_status === 'ok' ? g.stabilise_at : null;

  if (!er) {
    const body = [g.reason && g.reason.replace(/\.$/, '') + '.', g.advice].filter(Boolean).join(' ');
    const direct = g.stabilise_status === 'no_confirmed_er' || g.stabilise_status === 'too_far';
    return (
      <>
        <Banner tone="alert" icon="alert" title={direct ? 'Go direct, call dispatcher' : `Over the ${match.budget_min} min limit`} body={body} />
        <Text variant="caption" tone="muted">{caveat}</Text>
      </>
    );
  }

  const saved = er.time_saved_min;
  return (
    <Card tone="alert">
      <View style={{ gap: space['3'] }}>
        <View>
          <Text variant="heading" tone="alert">Stabilise first</Text>
          <Text variant="caption">{`The capable hospital is over the ${match.budget_min} min limit.`}</Text>
        </View>
        <View style={{ gap: space['2'] }}>
          <Text variant="heading">{`Step 1. Go to ${er.name}`}</Text>
          <Text variant="caption" tone="muted">
            {`About ${Math.round(er.time_typical_min)} min away` +
              (typeof saved === 'number' ? `, ${Math.round(saved)} min sooner` : '') +
              `. Emergency room evidence: ${EVIDENCE_LABEL[er.emergency_evidence]}.`}
          </Text>
          {replyState ? (
            <ReplyStatus state={replyState} onRerank={onRerank} onResend={onPrealertStabilise} />
          ) : sendState === 'sent' ? null : (
            <Button
              label="Pre-alert this emergency room"
              icon="bell"
              onPress={() => onPrealertStabilise?.()}
              loading={sendState === 'sending'}
              fullWidth
              accessibilityLabel={`Send pre-alert to the emergency department at ${er.name}`}
            />
          )}
          {sendState === 'error' ? (
            <Text variant="caption" tone="alert">Pre-alert not sent. Check the connection and try again.</Text>
          ) : null}
        </View>
        {g.transfer_to ? (
          <View>
            <Text variant="heading">{`Step 2. Transfer to ${g.transfer_to.name}`}</Text>
            <Text variant="caption" tone="muted">Send its pre-alert from the card below.</Text>
          </View>
        ) : null}
        <Text variant="caption" tone="muted">{caveat}</Text>
      </View>
    </Card>
  );
}

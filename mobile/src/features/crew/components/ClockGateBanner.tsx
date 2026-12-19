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
  const caveat = (
    <Text variant="caption" tone="muted">
      Budgets are illustrative and have not been reviewed by a clinician.
    </Text>
  );

  if (g.stabilise_status === 'no_confirmed_er' || g.stabilise_status === 'too_far') {
    const body = [g.reason && g.reason.replace(/\.$/, '') + '.', g.advice].filter(Boolean).join(' ');
    return (
      <>
        <Banner tone="alert" icon="alert" title="Go direct, call dispatcher" body={body} />
        {caveat}
      </>
    );
  }

  const parts: string[] = [];
  if (g.reason) parts.push(g.reason.replace(/\.$/, '') + '.');
  if (g.advice) parts.push(g.advice);
  const er = g.stabilise_status === 'ok' ? g.stabilise_at : null;
  if (er) {
    const saved = er.time_saved_min;
    parts.push(
      `Stabilise at ${er.name} (about ${Math.round(er.time_typical_min)} min)` +
        (typeof saved === 'number' ? `, about ${Math.round(saved)} min saved.` : '.'),
    );
  }
  if (g.transfer_to) parts.push(`Transfer to ${g.transfer_to.name}.`);
  return (
    <>
      <Banner tone="alert" icon="clock" title={`Over the ${match.budget_min} min budget`} body={parts.join(' ')} />
      {er ? (
        <Card>
          <View style={{ gap: space['2'] }}>
            <Text variant="heading">{er.name}</Text>
            <Text variant="caption" tone="muted">{`ER evidence: ${EVIDENCE_LABEL[er.emergency_evidence]}`}</Text>
            {replyState ? (
              <ReplyStatus state={replyState} onRerank={onRerank} onResend={onPrealertStabilise} />
            ) : sendState === 'sent' ? null : (
              <Button
                label="Pre-alert the emergency department too"
                icon="bell"
                variant="secondary"
                onPress={() => onPrealertStabilise?.()}
                loading={sendState === 'sending'}
                fullWidth
                accessibilityLabel={`Send pre-alert to the emergency department at ${er.name}`}
              />
            )}
            {sendState === 'error' ? (
              <Text variant="caption" tone="alert">
                Pre-alert not sent. Check the connection and try again.
              </Text>
            ) : null}
          </View>
        </Card>
      ) : null}
      {caveat}
    </>
  );
}

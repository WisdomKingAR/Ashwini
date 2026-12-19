import React from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, EvidenceMark, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { MatchResult } from '@/shared/api';
import type { ReplyState, SendState } from '../types';
import { ReplyStatus } from './ReplyStatus';

type Props = {
  result: MatchResult;
  sendState?: SendState;
  replyState?: ReplyState;
  onSend: () => void;
  onRerank?: () => void;
};

export function ResultCard({ result, sendState, replyState, onSend, onRerank }: Props) {
  const { space } = useTheme();
  const range = `${Math.round(result.time_typical_min)} to ${Math.round(result.time_slow_min)} min`;
  return (
    <Card tone={result.rank === 1 && result.within_budget ? 'ready' : 'default'}>
      <View style={{ gap: space['2'] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space['2'] }}>
          <View style={{ flex: 1 }}>
            <Text variant="heading">{`${result.rank}. ${result.name}`}</Text>
            <Text variant="caption" tone="muted">{`${result.area}, ${result.owner}`}</Text>
          </View>
          <Text variant="title">{range}</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space['2'], alignItems: 'center' }}>
          <EvidenceMark evidence={result.evidence} showLabel />
          {result.within_budget ? (
            <Badge label="Within budget" tone="ready" icon="check" />
          ) : (
            <Badge label="Over budget" tone="alert" icon="clock" />
          )}
          {result.learned ? <Badge label="Learned from replies" tone="primary" icon="bell" /> : null}
        </View>
        <Text variant="caption" tone="muted">
          {`Typical to slow road time. Registry belief ${result.belief.toFixed(2)}.`}
        </Text>
        {replyState ? (
          <ReplyStatus state={replyState} onRerank={onRerank} onResend={onSend} />
        ) : sendState === 'sent' ? (
          <Badge label="Pre-alert sent" tone="ready" icon="check" />
        ) : (
          <Button
            label="Send pre-alert"
            icon="bell"
            onPress={onSend}
            loading={sendState === 'sending'}
            fullWidth
            accessibilityLabel={`Send pre-alert to ${result.name}`}
          />
        )}
        {sendState === 'error' ? (
          <Text variant="caption" tone="alert">
            Pre-alert not sent. Check the connection and try again.
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

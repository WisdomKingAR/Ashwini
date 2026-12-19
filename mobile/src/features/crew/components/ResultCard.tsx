import React from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, EvidenceMark, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { MatchResult } from '@/shared/api';
import type { ReplyState, SendState } from '../types';
import { ReplyStatus } from './ReplyStatus';

type Props = {
  result: MatchResult;
  best?: boolean;
  sendState?: SendState;
  replyState?: ReplyState;
  onSend: () => void;
  onRerank?: () => void;
  onRefused?: () => void;
};

export function ResultCard({ result, best = false, sendState, replyState, onSend, onRerank, onRefused }: Props) {
  const { space } = useTheme();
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
          <Text variant="caption" tone={result.within_budget ? 'ready' : 'alert'} weight="bold">
            {result.within_budget ? 'Within time limit' : 'Over time limit'}
          </Text>
          {result.learned ? <Text variant="caption" tone="muted">Updated by hospital replies</Text> : null}
        </View>
        {replyState ? (
          <ReplyStatus state={replyState} onRerank={onRerank} onResend={onSend} onRefused={onRefused} />
        ) : sendState === 'sent' ? (
          <Badge label="Pre-alert sent" tone="ready" icon="check" />
        ) : (
          <Button
            label="Send pre-alert"
            icon="bell"
            variant={best ? 'primary' : 'secondary'}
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

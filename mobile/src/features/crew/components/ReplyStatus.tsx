import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Badge, Button, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { ReplyState } from '../types';

type Props = {
  state: ReplyState;
  onRerank?: () => void;
  onResend?: () => void;
  /** Offered once a pre-alert is accepted, in case the hospital turns the patient away on arrival. */
  onRefused?: () => void;
  /** After a decline: alert the next hospital in one tap. Takes the place of Re-rank. */
  next?: { name: string; onPress: () => void };
};

export function ReplyStatus({ state, onRerank, onResend, onRefused, next }: Props) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space['2'] }}>
      {state === 'waiting' ? (
        <>
          <Badge label="Pre-alert sent, waiting for reply" tone="caution" icon="clock" />
          <Button label="Reply as the hospital (demo)" icon="hospital" variant="secondary" onPress={() => router.push('/hospital')} fullWidth />
        </>
      ) : null}
      {state === 'accepted' ? (
        <>
          <Badge label="Accepted" tone="ready" icon="check" />
          {onRefused ? (
            <Button label="Refused on arrival" icon="cross" variant="secondary" tone="alert" onPress={onRefused} fullWidth />
          ) : null}
        </>
      ) : null}
      {state === 'declined' ? (
        <>
          <Badge label="Declined" tone="alert" icon="cross" />
          {next ? (
            <Button label={`Alert next best: ${next.name}`} icon="bell" onPress={next.onPress} fullWidth />
          ) : onRerank ? (
            <Button label="Re-rank" icon="refresh" variant="secondary" onPress={onRerank} fullWidth />
          ) : null}
        </>
      ) : null}
      {state === 'cancelled' ? (
        <>
          <Badge label="Cancelled, going elsewhere" tone="caution" icon="cross" />
          {onResend ? <Button label="Send again" icon="bell" variant="secondary" onPress={onResend} fullWidth /> : null}
        </>
      ) : null}
      {state === 'no_reply' ? (
        <>
          <Badge label="No reply" tone="caution" icon="alert" />
          <Text variant="caption" tone="caution">
            No reply. Go to the best hospital and send the pre-alert again when signal returns
          </Text>
          {onResend ? <Button label="Send again" icon="bell" variant="secondary" onPress={onResend} fullWidth /> : null}
        </>
      ) : null}
    </View>
  );
}

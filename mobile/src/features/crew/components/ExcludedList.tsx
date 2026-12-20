import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Excluded, MoreCapable } from '@/shared/api';

export function ExcludedList({ items }: { items: Excluded[] }) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space['2'] }}>
      <Button
        variant="secondary"
        label={open ? 'Hide hospitals not ranked for this' : `${items.length} hospitals not ranked for this`}
        onPress={() => setOpen((o) => !o)}
        fullWidth
      />
      {open
        ? items.map((e) => (
            <Card key={e.hospital_id}>
              <Text variant="body" weight="medium">
                {e.name}
              </Text>
              <Text variant="caption" tone="muted">
                {e.reason}
              </Text>
            </Card>
          ))
        : null}
    </View>
  );
}

export function MoreList({ items }: { items: MoreCapable[] }) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space['2'] }}>
      <Button
        variant="secondary"
        label={open ? 'Hide the rest' : `${items.length} more can treat this`}
        onPress={() => setOpen((o) => !o)}
        fullWidth
      />
      {open
        ? items.map((m) => (
            <Card key={m.hospital_id}>
              <Text variant="body" weight="medium">
                {m.rank}. {m.name}
              </Text>
              {m.off_duty ? (
                <Text variant="caption" tone="muted">
                  Reports no specialist on duty
                </Text>
              ) : null}
            </Card>
          ))
        : null}
    </View>
  );
}

import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { Excluded } from '@/shared/api';

export function ExcludedList({ items }: { items: Excluded[] }) {
  const { space } = useTheme();
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <View style={{ gap: space['2'] }}>
      <Button
        variant="secondary"
        label={open ? 'Hide hospitals that cannot treat this' : `${items.length} hospitals cannot treat this`}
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

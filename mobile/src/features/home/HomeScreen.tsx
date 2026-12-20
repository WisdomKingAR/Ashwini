import React from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { inset, raised, useTheme } from '../../shared/theme';
import { Badge, Banner, Button, Card, Icon, IconName, SimulatedChip, Text } from '../../shared/ui';
import { HERO_SCENE_HEIGHT, HeroScene } from './HeroScene';

export type ServerStatus = 'ok' | 'waking' | 'down';
export type HomeScreenProps = {
  serverStatus?: ServerStatus;
  onTryCrew: () => void;
  onSeeEvidence: () => void;
  onOpenHospital: () => void;
};

const MAX_WIDTH = 560;
const HERO_HEIGHT_SHARE = 0.55;
const TEXT_RESERVE_SHARE = 0.72; // space kept clear for the road scene under the text
const ICON_CIRCLE = 40;
const BAR_HEIGHT = 8;
const STACK_BELOW = 480; // hero buttons stack full width below this width

const STEPS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'heart', title: 'Say what the patient needs', body: 'Choose the condition, such as a heart, brain or injury case.' },
  { icon: 'hospital', title: 'Hospitals without a clear claim drop out', body: 'The list keeps only places the registry shows can take the case.' },
  { icon: 'clock', title: 'Travel time as a range', body: 'If the capable hospital is out of time, the app says stabilise first.' },
  { icon: 'bell', title: 'Pre-alert and reply', body: 'The hospital gets a short pre-alert and answers accept or decline.' },
];

const RESULTS: { label: string; minutes: number }[] = [
  { label: 'Nearest capable hospital', minutes: 32 },
  { label: 'With a pre-alert reply', minutes: 20 },
  { label: 'With ASHWINI learning from replies', minutes: 17 },
];
const MAX_MINUTES = 32;

const REAL = ['Hospital locations', 'Road times', 'Registry evidence'];
const SIMULATED = ['Availability', 'Replies', 'Traffic', 'Results'];

function HeroContent({ onTryCrew, onOpenHospital, topInset }: { onTryCrew: () => void; onOpenHospital: () => void; topInset: number }) {
  const { space } = useTheme();
  const { width } = useWindowDimensions();
  const stacked = width < STACK_BELOW;
  return (
    <View
      style={{
        paddingTop: topInset + space['5'],
        paddingHorizontal: space['4'],
        paddingBottom: HERO_SCENE_HEIGHT * TEXT_RESERVE_SHARE,
        gap: space['4'],
      }}
    >
      <Text variant="display">Where should this ambulance go?</Text>
      <Text tone="muted">Find a hospital that can treat the case and warn it before you arrive.</Text>
      <View style={[stacked ? styles.stack : styles.row, { gap: space['3'] }]}>
        <View style={stacked ? undefined : styles.grow}>
          <Button label="New emergency" onPress={onTryCrew} fullWidth icon="ambulance" />
        </View>
        <View style={stacked ? undefined : styles.grow}>
          <Button label="Hospital inbox" onPress={onOpenHospital} variant="secondary" fullWidth icon="hospital" />
        </View>
      </View>
      <SimulatedChip />
    </View>
  );
}

export function HomeScreen({ serverStatus = 'ok', onTryCrew, onSeeEvidence, onOpenHospital }: HomeScreenProps) {
  const { colors, space, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const heroWidth = Math.min(windowWidth, MAX_WIDTH);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + space['6'] }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.column, { maxWidth: MAX_WIDTH }]}>
          {/* The hero is a bright clinical day scene. */}
          <HeroScene width={heroWidth} minHeight={windowHeight * HERO_HEIGHT_SHARE}>
            <HeroContent onTryCrew={onTryCrew} onOpenHospital={onOpenHospital} topInset={insets.top} />
          </HeroScene>

          <View style={{ padding: space['4'], gap: space['6'] }}>
            {serverStatus === 'waking' ? (
              <Banner tone="caution" title="Waking the server, this can take a minute" />
            ) : null}
            {serverStatus === 'down' ? (
              <Banner tone="info" title="Server not reachable. Registry still works offline." />
            ) : null}

            <View style={{ gap: space['4'] }}>
              <Text variant="title">How it works</Text>
              {STEPS.map((step) => (
                <View key={step.title} style={[styles.row, styles.top, { gap: space['3'] }]}>
                  <View
                    style={[
                      styles.iconCircle,
                      { backgroundColor: colors.surface, borderRadius: ICON_CIRCLE / 2, borderWidth: 1, borderColor: colors.line },
                      raised('low'),
                    ]}
                  >
                    <Icon name={step.icon} size={22} color={colors.primary} />
                  </View>
                  <View style={styles.grow}>
                    <Text variant="heading">{step.title}</Text>
                    <Text tone="muted">{step.body}</Text>
                  </View>
                </View>
              ))}
            </View>

            <Card>
              <View style={{ gap: space['4'] }}>
                <View style={[styles.row, styles.between]}>
                  <Text variant="heading">Time to a hospital that can take the case</Text>
                </View>
                {RESULTS.map((r) => (
                  <View key={r.label} style={{ gap: space['1'] }}>
                    <View style={[styles.row, styles.between]}>
                      <View style={styles.grow}>
                        <Text variant="label" tone="muted">{r.label}</Text>
                      </View>
                      <Text variant="title">{`${r.minutes} min`}</Text>
                    </View>
                    <View style={[{ height: BAR_HEIGHT, borderRadius: radius.chip, backgroundColor: colors.surfaceSunken }, inset()]}>
                      <View
                        style={{
                          height: BAR_HEIGHT,
                          borderRadius: radius.chip,
                          width: `${Math.round((r.minutes / MAX_MINUTES) * 100)}%`,
                          backgroundColor: colors.primary,
                        }}
                      />
                    </View>
                  </View>
                ))}
                <SimulatedChip />
                <Text variant="caption" tone="muted">
                  Simulated mean minutes to a hospital that can take the case. Not a real world result.
                </Text>
                <Button label="See the evidence" onPress={onSeeEvidence} variant="secondary" fullWidth />
              </View>
            </Card>

            <View style={{ gap: space['3'] }}>
              <Text variant="title">Real and simulated</Text>
              <View style={[styles.row, styles.top, { gap: space['4'] }]}>
                <View style={[styles.grow, { gap: space['2'] }]}>
                  <Badge label="Real" tone="ready" icon="check" />
                  {REAL.map((t) => (
                    <Text key={t}>{t}</Text>
                  ))}
                </View>
                <View style={[styles.grow, { gap: space['2'] }]}>
                  <Badge label="Simulated" tone="caution" icon="info" />
                  {SIMULATED.map((t) => (
                    <Text key={t}>{t}</Text>
                  ))}
                </View>
              </View>
              <Text variant="caption" tone="muted">
                ASHWINI supports the crew's decision. The crew can pick any hospital.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: { width: '100%' },
  stack: { flexDirection: 'column' },
  row: { flexDirection: 'row' },
  top: { alignItems: 'flex-start' },
  between: { justifyContent: 'space-between', alignItems: 'center' },
  grow: { flex: 1 },
  iconCircle: { width: ICON_CIRCLE, height: ICON_CIRCLE, alignItems: 'center', justifyContent: 'center' },
});

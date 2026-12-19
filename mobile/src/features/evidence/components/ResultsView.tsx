import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { Badge, Card, Text } from '@/shared/ui';
import { useTheme } from '@/shared/theme';
import type { SimulationSummary } from '@/shared/api';

function Bars({ summary }: { summary: SimulationSummary }) {
  const { colors, radius, space } = useTheme();
  const max = Math.max(...summary.policies.map((p) => p.p90_min));
  return (
    <View style={{ gap: space['3'] }}>
      {summary.policies.map((p) => (
        <View key={p.key} style={{ gap: space['1'] }}>
          <Text variant="label">{p.label}</Text>
          <View style={{ height: 14, borderRadius: radius.chip, backgroundColor: colors.surfaceSunken }}>
            <View
              style={{ height: 14, width: `${(p.p90_min / max) * 100}%`, borderRadius: radius.chip, backgroundColor: colors.line }}
            />
            <View
              style={{ position: 'absolute', height: 14, width: `${(p.mean_min / max) * 100}%`, borderRadius: radius.chip, backgroundColor: colors.primary }}
            />
          </View>
          <Text variant="caption" tone="muted">{`Mean ${p.mean_min.toFixed(1)} min, 90th percentile ${p.p90_min.toFixed(1)} min`}</Text>
        </View>
      ))}
      <Text variant="caption" tone="muted">Dark bar is the mean, light bar is the 90th percentile.</Text>
    </View>
  );
}

function Curve({ summary }: { summary: SimulationSummary }) {
  const { colors, space } = useTheme();
  const pts = summary.learning_curve;
  const W = 300;
  const H = 120;
  const P = 12;
  const ys = pts.map((p) => p.mean_min);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const x = (i: number) => P + (i / Math.max(pts.length - 1, 1)) * (W - 2 * P);
  const y = (v: number) => P + (1 - (v - lo) / Math.max(hi - lo, 0.01)) * (H - 2 * P);
  const line = pts.map((p, i) => `${x(i)},${y(p.mean_min)}`).join(' ');
  const first = pts[0];
  const last = pts[pts.length - 1];
  return (
    <View style={{ gap: space['2'] }}>
      <Svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        accessibilityLabel={`Learning curve. Mean time falls from ${first.mean_min.toFixed(1)} to ${last.mean_min.toFixed(1)} minutes as hospitals reporting a live status feed rise from ${first.reporting} to ${last.reporting} of ${last.reporting}.`}
      >
        <Polyline points={line} fill="none" stroke={colors.primary} strokeWidth={3} />
        <Circle cx={x(0)} cy={y(first.mean_min)} r={4} fill={colors.primary} />
        <Circle cx={x(pts.length - 1)} cy={y(last.mean_min)} r={4} fill={colors.primary} />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text variant="caption" tone="muted">{`${first.reporting} of ${last.reporting} hospitals reporting live status`}</Text>
        <Text variant="caption" tone="muted">{`${last.reporting} of ${last.reporting}`}</Text>
      </View>
      <Text variant="caption" tone="muted">
        {`Mean minutes as more hospitals share live status, 0 to ${last.reporting} of ${last.reporting}. Simulated. From ${first.mean_min.toFixed(1)} to ${last.mean_min.toFixed(1)}.`}
      </Text>
    </View>
  );
}

export function ResultsView({ summary }: { summary: SimulationSummary }) {
  const { space } = useTheme();
  return (
    <View style={{ gap: space['4'] }}>
      <Badge label={summary.label} tone="caution" icon="info" />
      <Card>
        <Text variant="heading">Policies compared</Text>
        <View style={{ marginTop: space['3'] }}>
          <Bars summary={summary} />
        </View>
      </Card>
      <Card>
        <Text variant="heading">Learning curve</Text>
        <View style={{ marginTop: space['3'] }}>
          <Curve summary={summary} />
        </View>
      </Card>
      <Card>
        <Text variant="heading">Assumptions</Text>
        <View style={{ marginTop: space['2'], gap: space['2'] }}>
          {summary.assumptions.map((a) => (
            <Text key={a} variant="body">{`\u2022 ${a}`}</Text>
          ))}
        </View>
      </Card>
    </View>
  );
}

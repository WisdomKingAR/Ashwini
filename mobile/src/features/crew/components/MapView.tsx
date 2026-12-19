import React, { useState } from 'react';
import { LayoutChangeEvent, View } from 'react-native';
import Svg, { Circle, G, Line, Text as SvgText } from 'react-native-svg';
import { Text } from '@/shared/ui';
import { inset, useTheme } from '@/shared/theme';
import type { Hospital, MatchResult, Origin } from '@/shared/api';

type Props = {
  hospitals: Hospital[];
  origin: Origin;
  results: MatchResult[];
  width?: number;
};

const DEFAULT_W = 320;
const H = 380;
const PAD = 40;
const CAPABLE_R = 11;
const EXCLUDED_R = 6;
const MARKED_R = 10; // excluded hospital that needs a letter marker
const ORIGIN_R = 9;
const LABEL_GAP = 4;
const CHAR_WIDTH_EM = 0.6; // estimated glyph width as a share of font size
const LABEL_PAD = 2;

type Box = { x1: number; y1: number; x2: number; y2: number };
type Placed = { hospital: Hospital; x: number; y: number; rank?: number; label?: { x: number; y: number; anchor: 'start' | 'middle' | 'end' }; letter?: string };

const overlaps = (a: Box, b: Box) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
const circleBox = (x: number, y: number, r: number): Box => ({ x1: x - r, y1: y - r, x2: x + r, y2: y + r });

/** Schematic map: equirectangular fit of real coordinates, no tiles, works offline. */
export function MapView({ hospitals, origin, results }: Props) {
  const { colors, fonts, type, space, radius } = useTheme();
  const [W, setW] = useState(DEFAULT_W);
  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w > 0 && w !== W) setW(w);
  };
  const fontSize = type.caption.size;
  const lineH = fontSize + 2;

  const pts = [...hospitals.map((h) => ({ lat: h.lat, lon: h.lon })), { lat: origin.lat, lon: origin.lon }];
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const cosLat = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const spanX = Math.max((maxLon - minLon) * cosLat, 0.001);
  const spanY = Math.max(maxLat - minLat, 0.001);
  const scale = Math.min((W - 2 * PAD) / spanX, (H - 2 * PAD) / spanY);
  const offX = (W - spanX * scale) / 2;
  const offY = (H - spanY * scale) / 2;
  const project = (lat: number, lon: number) => ({
    x: offX + (lon - minLon) * cosLat * scale,
    y: offY + (maxLat - lat) * scale,
  });

  const rankById = new Map(results.map((r) => [r.hospital_id, r.rank]));
  const o = project(origin.lat, origin.lon);
  const top = results[0] ? hospitals.find((h) => h.id === results[0].hospital_id) : undefined;
  const topPt = top ? project(top.lat, top.lon) : null;

  // Label collision handling. Occupied boxes: every marker plus the incident label.
  const items: Placed[] = hospitals.map((h) => {
    const p = project(h.lat, h.lon);
    return { hospital: h, x: p.x, y: p.y, rank: rankById.get(h.id) };
  });
  const occupied: Box[] = [
    circleBox(o.x, o.y, ORIGIN_R + 2),
    { x1: o.x - 30, y1: o.y + ORIGIN_R + 2, x2: o.x + 30, y2: o.y + ORIGIN_R + 2 + lineH },
    ...items.map((it) => circleBox(it.x, it.y, it.rank !== undefined ? CAPABLE_R : MARKED_R)),
  ];
  const nameOf = (h: Hospital) => h.name.replace(' Hospital', '');
  // Place ranked hospitals first, then the excluded ones.
  const order = [...items].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  const legend: { marker: string; name: string }[] = [];
  let letterCode = 65;
  order.forEach((it) => {
    const name = nameOf(it.hospital);
    const w = name.length * fontSize * CHAR_WIDTH_EM;
    const r = (it.rank !== undefined ? CAPABLE_R : EXCLUDED_R) + LABEL_GAP;
    const cands: { box: Box; label: NonNullable<Placed['label']> }[] = [
      { box: { x1: it.x - w / 2, y1: it.y - r - lineH, x2: it.x + w / 2, y2: it.y - r }, label: { x: it.x, y: it.y - r - 3, anchor: 'middle' } },
      { box: { x1: it.x + r, y1: it.y - lineH / 2, x2: it.x + r + w, y2: it.y + lineH / 2 }, label: { x: it.x + r, y: it.y + fontSize / 2 - 2, anchor: 'start' } },
      { box: { x1: it.x - r - w, y1: it.y - lineH / 2, x2: it.x - r, y2: it.y + lineH / 2 }, label: { x: it.x - r, y: it.y + fontSize / 2 - 2, anchor: 'end' } },
      { box: { x1: it.x - w / 2, y1: it.y + r, x2: it.x + w / 2, y2: it.y + r + lineH }, label: { x: it.x, y: it.y + r + fontSize - 1, anchor: 'middle' } },
    ];
    const fit = cands.find(
      (c) =>
        c.box.x1 >= LABEL_PAD && c.box.x2 <= W - LABEL_PAD && c.box.y1 >= LABEL_PAD && c.box.y2 <= H - LABEL_PAD &&
        !occupied.some((b) => overlaps(c.box, b)),
    );
    if (fit) {
      it.label = fit.label;
      occupied.push(fit.box);
    } else if (it.rank !== undefined) {
      legend.push({ marker: String(it.rank), name });
    } else {
      it.letter = String.fromCharCode(letterCode);
      letterCode += 1;
      legend.push({ marker: it.letter, name });
    }
  });

  return (
    <View style={{ gap: space['2'] }} onLayout={onLayout}>
      <View
        style={[
          { borderRadius: radius.card, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
          inset(),
        ]}
      >
      <Svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        accessibilityLabel="Schematic map of the incident and the hospitals in the registry. Hospitals that can take the case are numbered by rank."
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <G key={f}>
            <Line x1={W * f} y1={0} x2={W * f} y2={H} stroke={colors.line} strokeWidth={1} />
            <Line x1={0} y1={H * f} x2={W} y2={H * f} stroke={colors.line} strokeWidth={1} />
          </G>
        ))}
        {topPt ? (
          <Line x1={o.x} y1={o.y} x2={topPt.x} y2={topPt.y} stroke={colors.primary} strokeWidth={2} strokeDasharray="6 5" />
        ) : null}
        {items.map((it) => {
          const capable = it.rank !== undefined;
          const r = capable ? CAPABLE_R : it.letter ? MARKED_R : EXCLUDED_R;
          return (
            <G key={it.hospital.id}>
              <Circle
                cx={it.x}
                cy={it.y}
                r={r}
                fill={capable ? colors.ready : colors.surface}
                stroke={capable ? colors.surface : colors.textMuted}
                strokeWidth={capable ? 3 : 2}
              />
              {capable ? (
                <SvgText x={it.x} y={it.y + 4} fontSize={12} fontFamily={fonts.bodyBold} fill={colors.onReady} textAnchor="middle">
                  {String(it.rank)}
                </SvgText>
              ) : it.letter ? (
                <SvgText x={it.x} y={it.y + 4} fontSize={12} fontFamily={fonts.bodyBold} fill={colors.text} textAnchor="middle">
                  {it.letter}
                </SvgText>
              ) : null}
              {it.label ? (
                <SvgText x={it.label.x} y={it.label.y} fontSize={fontSize} fontFamily={fonts.bodyMedium} fill={colors.text} textAnchor={it.label.anchor}>
                  {nameOf(it.hospital)}
                </SvgText>
              ) : null}
            </G>
          );
        })}
        <Circle cx={o.x} cy={o.y} r={ORIGIN_R} fill={colors.alert} stroke={colors.surface} strokeWidth={3} />
        <SvgText x={o.x} y={o.y + ORIGIN_R + 2 + fontSize - 1} fontSize={fontSize} fontFamily={fonts.bodyBold} fill={colors.alertText} textAnchor="middle">
          Incident
        </SvgText>
      </Svg>
      </View>
      {legend.length > 0 ? (
        <View style={{ gap: space['1'] }}>
          {legend.map((l) => (
            <Text key={l.marker + l.name} variant="caption">{`${l.marker}. ${l.name}`}</Text>
          ))}
        </View>
      ) : null}
      <Text variant="caption" tone="muted">
        Schematic only, not to scale for roads. Filled green dots can take the case, hollow dots are excluded.
        The dashed line joins the incident to the top ranked hospital.
      </Text>
    </View>
  );
}

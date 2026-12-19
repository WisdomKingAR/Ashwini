import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, PanResponder, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { LinearGradient as SkyGradient } from 'expo-linear-gradient';
import { Accelerometer } from 'expo-sensors';
import { useTheme } from '../../shared/theme';
import {
  AX,
  AY,
  BACK,
  BAR,
  TX,
  X0,
  BEAM_HALF,
  BEAM_LEN,
  CANVAS_H,
  CANVAS_W,
  LEN,
  P,
  WHEEL_R,
  WHEEL_S,
  WID,
  bodyShapes,
  lampShapes,
  pts,
} from './ambulanceModel';

// Scene layout constants (all colours and timings come from tokens).
const SCENE_HEIGHT = 300;
export const HERO_SCENE_HEIGHT = SCENE_HEIGHT;
const SKYLINE_HEIGHT = 96;
const NEAR_SKYLINE_HEIGHT = 70;
const SKY_T = 175; // ground line (across the road) where the buildings stand
const ROAD_FAR_T = 170; // far kerb
const ROAD_NEAR_T = -450; // reaches below the scene so the bottom corner is always road
const KERB_NEAR_T = -90;
const KERB_FAR_T = 150;
const LANES: { t: number; thick: number; len: number }[] = [
  { t: -30, thick: 16, len: 40 },
  { t: 100, thick: 10, len: 34 },
];
const DASH_PERIOD = 80; // in ground units along the direction of travel
const PERSPECTIVE = 900;
const TILT_Y_DEG = 9;
const TILT_X_DEG = 6;
const TILT_PARALLAX_PX = 8;
const AMBULANCE_PARALLAX = 1.7; // nearer layers shift more than far ones
const ROAD_PARALLAX = 0.6;
const FAR_SPEED_SHARE = 0.08; // building speeds as a share of the road speed: far slowest
const NEAR_SPEED_SHARE = 0.28;
const CLOUD_SPEED_SHARE = 0.04;
const BOB_MS = 760;
const BOB_PX = 2.5;
const BEAM_SWEEP_DEG = 9;
const SENSOR_INTERVAL_MS = 60;
const SENSOR_GAIN = 2;
const PAN_RANGE_PX = 140;
const LIGHT_DIM = 0.15;
const SHADOW_OPACITY = 0.3;
const SKY_OVERLAP = 8; // buildings run this far below the kerb line so the road covers their feet
const TYRE_RADIUS = WHEEL_R + 4;

const SKEW_DEG = (Math.atan2(AY, AX) * 180) / Math.PI;
const AMBULANCE_MAX_WIDTH = 300;
const AMBULANCE_WIDTH_SHARE = 0.8;

type Rectangle = { x: number; y: number; w: number; h: number };

function makeSkyline(seed: number, width: number, height: number, minH: number, count: number): Rectangle[] {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const slot = width / count;
  const out: Rectangle[] = [];
  for (let i = 0; i < count; i += 1) {
    const h = minH + rand() * (height - minH);
    const w = slot * (0.7 + rand() * 0.3);
    out.push({ x: i * slot, y: height - h, w, h });
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

type SkylineProps = { width: number; height: number; fill: string; rects: Rectangle[]; windowFill?: string };

function Skyline({ width, height, fill, rects, windowFill }: SkylineProps) {
  const tiles = [0, width];
  return (
    <Svg width={width * 2} height={height}>
      {tiles.map((dx) => (
        <G key={dx} x={dx}>
          {rects.map((r, i) => (
            <Rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={fill} />
          ))}
          {windowFill
            ? rects
                .filter((_, i) => i % 2 === 0)
                .map((r, i) => (
                  <Rect key={`w${i}`} x={r.x + r.w * 0.3} y={r.y + 8} width={3} height={4} fill={windowFill} opacity={0.5} />
                ))
            : null}
        </G>
      ))}
    </Svg>
  );
}

/** A soft round light. One radial gradient, no blur filter, so it stays cheap on Android. */
function GlowDisc({ id, width, height, color, peak }: { id: string; width: number; height: number; color: string; peak: number }) {
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0" stopColor={color} stopOpacity={peak} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${id})`} />
    </Svg>
  );
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

/** A few faint clouds. Two tiles so the layer loops. */
function Clouds({ width, fill }: { width: number; fill: string }) {
  const spec = [
    [0.12, 34, 70, 14],
    [0.42, 62, 90, 16],
    [0.74, 28, 64, 12],
  ];
  return (
    <Svg width={width * 2} height={110}>
      {[0, width].map((dx) => (
        <G key={dx} x={dx}>
          {spec.map(([fx, y, rx, ry], i) => (
            <G key={i}>
              <Ellipse cx={fx * width} cy={y} rx={rx} ry={ry} fill={fill} opacity={0.55} />
              <Ellipse cx={fx * width + rx * 0.45} cy={y - ry * 0.6} rx={rx * 0.55} ry={ry * 0.9} fill={fill} opacity={0.55} />
            </G>
          ))}
        </G>
      ))}
    </Svg>
  );
}

export type HeroSceneProps = { width: number; minHeight: number; children?: React.ReactNode };

/**
 * The daylight road scene. Transform and opacity only, driven by Reanimated shared values.
 * Direction of travel: the ambulance drives toward its nose (left and down on screen). The road marks,
 * buildings and clouds flow backward along BACK, far layers slowest, and the wheels roll forward at the
 * road speed. All of it comes from the same oblique projection that draws the ambulance.
 */
export function HeroScene({ width, minHeight, children }: HeroSceneProps) {
  const { colors, motion, reduceMotion } = useTheme();
  const hero = colors.hero;
  const appActive = useAppActive();
  const running = appActive && !reduceMotion;

  const roadT = useSharedValue(0);
  const farT = useSharedValue(0);
  const nearT = useSharedValue(0);
  const cloudT = useSharedValue(0);
  const wheelT = useSharedValue(0);
  const lightT = useSharedValue(0);
  const bobT = useSharedValue(0);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);

  // Ambulance placement in the scene.
  const aw = Math.min(width * AMBULANCE_WIDTH_SHARE, AMBULANCE_MAX_WIDTH);
  const k = aw / CANVAS_W;
  const ah = CANVAS_H * k;
  const ambLeft = (width - aw) / 2 - 10 * k; // beams reach left, so the body sits slightly right of centre
  const ambBottom = SCENE_HEIGHT * 0.045;
  const canvasTop = SCENE_HEIGHT - ambBottom - ah;

  /** Ground point (s along the vehicle, t across it, h up) to scene pixels. Same projection as the body. */
  const toScene = (s: number, t: number, h = 0): [number, number] => {
    const [cx, cy] = P(s, t, h);
    return [ambLeft + k * cx, canvasTop + k * cy];
  };
  const sAtX = (x: number, t: number) => ((x - ambLeft) / k - X0 + TX * t) / AX;
  const poly = (list: [number, number, number][]) => list.map(([s, t, h]) => toScene(s, t, h).map((v) => v.toFixed(1)).join(',')).join(' ');

  // Speeds. One road speed, in pixels per second along the direction of travel's opposite.
  const roadMs = motion.heroRoadLoopMs;
  const roadPxPerSec = (k * AX * DASH_PERIOD) / (roadMs / 1000);
  const loopMs = (share: number) => Math.round((width / (roadPxPerSec * share)) * 1000);
  const farMs = loopMs(FAR_SPEED_SHARE);
  const nearMs = loopMs(NEAR_SPEED_SHARE);
  const cloudMs = loopMs(CLOUD_SPEED_SHARE);
  // One tyre turn covers one tyre circumference of road.
  const wheelMs = Math.round(((2 * Math.PI * TYRE_RADIUS) / DASH_PERIOD) * roadMs);

  useEffect(() => {
    const all = [roadT, farT, nearT, cloudT, wheelT, lightT, bobT];
    if (!running) {
      all.forEach((v) => cancelAnimation(v));
      // Still pose: road and wheels at rest, both lamps half lit.
      roadT.value = 0;
      wheelT.value = 0;
      bobT.value = 0;
      lightT.value = 0.5;
      tx.value = 0;
      ty.value = 0;
      return;
    }
    const loop = (ms: number) => withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
    roadT.value = loop(roadMs);
    farT.value = loop(farMs);
    nearT.value = loop(nearMs);
    cloudT.value = loop(cloudMs);
    wheelT.value = loop(wheelMs);
    lightT.value = withRepeat(withTiming(1, { duration: motion.heroLightMs, easing: Easing.inOut(Easing.quad) }), -1, true);
    bobT.value = withRepeat(withTiming(1, { duration: BOB_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => all.forEach((v) => cancelAnimation(v));
  }, [running, roadMs, farMs, nearMs, cloudMs, wheelMs, motion.heroLightMs, roadT, farT, nearT, cloudT, wheelT, lightT, bobT, tx, ty]);

  // Tilt with the phone. Not available on web, so the drag below is the fallback there.
  useEffect(() => {
    if (!running || Platform.OS === 'web') return undefined;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        if (!(await Accelerometer.isAvailableAsync()) || cancelled) return;
        Accelerometer.setUpdateInterval(SENSOR_INTERVAL_MS);
        let base: { x: number; y: number } | null = null;
        sub = Accelerometer.addListener(({ x, y }) => {
          if (!base) base = { x, y };
          tx.value = withTiming(clamp((x - base.x) * SENSOR_GAIN, -1, 1), { duration: SENSOR_INTERVAL_MS * 2 });
          ty.value = withTiming(clamp((y - base.y) * SENSOR_GAIN, -1, 1), { duration: SENSOR_INTERVAL_MS * 2 });
        });
      } catch {
        // Sensor missing or blocked: drag still works.
      }
    })();
    return () => {
      cancelled = true;
      try {
        sub?.remove();
      } catch {
        // ignore
      }
    };
  }, [running, tx, ty]);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_e, g) => {
        tx.value = clamp(g.dx / PAN_RANGE_PX, -1, 1);
        ty.value = clamp(g.dy / PAN_RANGE_PX, -1, 1);
      },
      onPanResponderRelease: () => {
        tx.value = withSpring(0);
        ty.value = withSpring(0);
      },
      onPanResponderTerminate: () => {
        tx.value = withSpring(0);
        ty.value = withSpring(0);
      },
    }),
  ).current;

  // Road geometry, in ground units, wide enough to cover the scene plus one dash period either side.
  const sLo = sAtX(-2 * k * AX * DASH_PERIOD, ROAD_FAR_T) - DASH_PERIOD;
  const sHi = sAtX(width + 2 * k * AX * DASH_PERIOD, ROAD_NEAR_T) + DASH_PERIOD;
  const dashStart = Math.floor(sLo / DASH_PERIOD) * DASH_PERIOD;
  const dashCount = Math.ceil((sHi - dashStart) / DASH_PERIOD) + 1;
  const roadPoly = poly([[sLo, ROAD_FAR_T, 0], [sHi, ROAD_FAR_T, 0], [sHi, ROAD_NEAR_T, 0], [sLo, ROAD_NEAR_T, 0]]);
  const kerb = (t: number) => poly([[sLo, t, 0], [sHi, t, 0], [sHi, t + 5, 0], [sLo, t + 5, 0]]);

  // Buildings stand on the far kerb line, so they share its slope and slide along it.
  const horizonY = toScene(sAtX(0, SKY_T), SKY_T)[1];
  const farRects = useMemo(() => makeSkyline(7, width, SKYLINE_HEIGHT + SKY_OVERLAP, 36 + SKY_OVERLAP, 9), [width]);
  const nearRects = useMemo(() => makeSkyline(21, width, NEAR_SKYLINE_HEIGHT + SKY_OVERLAP, 26 + SKY_OVERLAP, 6), [width]);

  // Lamp and glow anchor points, in canvas units.
  const redLamp = P(BAR.s0, (BAR.t0 + BAR.tm) / 2, (BAR.h0 + BAR.h1) / 2);
  const blueLamp = P(BAR.s0, (BAR.tm + BAR.t1) / 2, (BAR.h0 + BAR.h1) / 2);
  const nose = P(0, WID / 2, 0);
  const castCentre = P(LEN * 0.3, WID / 2, 0);
  const body = useMemo(() => bodyShapes(), []);
  const lamps = useMemo(() => lampShapes(), []);
  const wheelPos = WHEEL_S.map((s) => P(s, 0, WHEEL_R));

  // Animated styles. Ground layers move along +s (right and slightly up), against the direction of travel.
  const sceneStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: PERSPECTIVE },
      { rotateY: `${tx.value * TILT_Y_DEG}deg` },
      { rotateX: `${-ty.value * TILT_X_DEG}deg` },
    ],
  }));
  const skew = `-${SKEW_DEG.toFixed(2)}deg`;
  const farStyle = useAnimatedStyle(() => ({
    transform: [{ skewY: skew }, { translateX: -width + farT.value * width + tx.value * TILT_PARALLAX_PX * 0.4 }],
  }));
  const nearStyle = useAnimatedStyle(() => ({
    transform: [{ skewY: skew }, { translateX: -width + nearT.value * width + tx.value * TILT_PARALLAX_PX }],
  }));
  const cloudStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -width + cloudT.value * width + tx.value * TILT_PARALLAX_PX * 0.2 }],
  }));
  const roadStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: k * BACK[0] * DASH_PERIOD * roadT.value + tx.value * TILT_PARALLAX_PX * ROAD_PARALLAX },
      { translateY: k * BACK[1] * DASH_PERIOD * roadT.value },
    ],
  }));
  const ambulanceStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value * TILT_PARALLAX_PX * AMBULANCE_PARALLAX }],
  }));
  const bobStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(bobT.value, [0, 1], [0, -BOB_PX]) }],
  }));
  const shadowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(bobT.value, [0, 1], [SHADOW_OPACITY, SHADOW_OPACITY * 0.7]),
    transform: [{ scale: interpolate(bobT.value, [0, 1], [1, 0.95]) }],
  }));
  const beamStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${tx.value * BEAM_SWEEP_DEG}deg` }],
  }));
  // Rolling forward: the top of the tyre moves toward the nose (left), which is anticlockwise on screen.
  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-wheelT.value * 360}deg` }] }));
  const redStyle = useAnimatedStyle(() => ({ opacity: interpolate(lightT.value, [0, 1], [1, LIGHT_DIM]) }));
  const blueStyle = useAnimatedStyle(() => ({ opacity: interpolate(lightT.value, [0, 1], [LIGHT_DIM, 1]) }));
  const redCastStyle = useAnimatedStyle(() => ({ opacity: interpolate(lightT.value, [0, 1], [1, 0]) }));
  const blueCastStyle = useAnimatedStyle(() => ({ opacity: interpolate(lightT.value, [0, 1], [0, 1]) }));

  const castX = (cx: number) => ambLeft + cx * k;
  const skylineCastY = SKYLINE_HEIGHT * 0.5;
  const skyBox = (h: number, extra: object) => ({ position: 'absolute' as const, left: 0, width: width * 2, height: h + SKY_OVERLAP, top: horizonY - h, transformOrigin: '0px 100%', ...extra });

  return (
    <View
      style={{ width, minHeight, overflow: 'hidden', backgroundColor: hero.skyTop }}
      {...(reduceMotion ? {} : pan.panHandlers)}
    >
      <SkyGradient colors={[hero.skyTop, hero.skyBottom]} start={{ x: 0.5, y: 0 }} end={{ x: 0.5, y: 1 }} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <Animated.View style={[styles.fill, { height: SCENE_HEIGHT }, sceneStyle]} pointerEvents="none">
        {/* faint clouds, the slowest layer */}
        <Animated.View style={[styles.layer, { top: 0 }, cloudStyle]}>
          <Clouds width={width} fill={hero.cloud} />
        </Animated.View>
        {/* far skyline */}
        <Animated.View style={[skyBox(SKYLINE_HEIGHT, {}), farStyle]}>
          <Skyline width={width} height={SKYLINE_HEIGHT + SKY_OVERLAP} fill={hero.skylineFar} rects={farRects} />
        </Animated.View>
        {/* near skyline */}
        <Animated.View style={[skyBox(NEAR_SKYLINE_HEIGHT, {}), nearStyle]}>
          <Skyline width={width} height={NEAR_SKYLINE_HEIGHT + SKY_OVERLAP} fill={hero.skylineNear} rects={nearRects} windowFill={hero.skylineWindow} />
        </Animated.View>
        {/* red and blue wash on the nearby buildings, in step with the lamps */}
        <Animated.View style={[styles.cast, { top: horizonY - skylineCastY - 40, left: castX(redLamp[0]) - 110 }, redCastStyle]}>
          <GlowDisc id="skyRed" width={220} height={140} color={hero.lightRed} peak={0.3} />
        </Animated.View>
        <Animated.View style={[styles.cast, { top: horizonY - skylineCastY - 40, left: castX(blueLamp[0]) - 110 }, blueCastStyle]}>
          <GlowDisc id="skyBlue" width={220} height={140} color={hero.lightBlue} peak={0.3} />
        </Animated.View>

        {/* road: the same oblique ground plane as the ambulance, marks stream backward */}
        <Svg width={width} height={SCENE_HEIGHT} style={StyleSheet.absoluteFill}>
          <Polygon points={roadPoly} fill={hero.road} />
          <Polygon points={kerb(KERB_FAR_T)} fill={hero.roadEdge} opacity={0.6} />
          <Polygon points={kerb(KERB_NEAR_T)} fill={hero.roadEdge} opacity={0.6} />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, roadStyle]}>
          <Svg width={width} height={SCENE_HEIGHT}>
            {LANES.map((lane) =>
              Array.from({ length: dashCount }).map((_, i) => {
                const s = dashStart + i * DASH_PERIOD;
                return (
                  <Polygon
                    key={`${lane.t}-${i}`}
                    points={poly([[s, lane.t, 0], [s + lane.len, lane.t, 0], [s + lane.len, lane.t + lane.thick, 0], [s, lane.t + lane.thick, 0]])}
                    fill={hero.roadLine}
                    opacity={0.95}
                  />
                );
              }),
            )}
          </Svg>
        </Animated.View>

        {/* ambulance, modelled in canvas units and scaled once */}
        <Animated.View style={[{ position: 'absolute', left: ambLeft, top: canvasTop, width: aw, height: ah }, ambulanceStyle]}>
          <View style={{ width: CANVAS_W, height: CANVAS_H, transformOrigin: '0px 0px', transform: [{ scale: k }] }}>
            {/* soft ground shadow, shrinks as the body rises */}
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${P(LEN / 2, WID / 2, 0)[0]}px ${P(LEN / 2, WID / 2, 0)[1]}px` }, shadowStyle]}>
              <Svg width={CANVAS_W} height={CANVAS_H}>
                <Polygon points={pts([[-4, -4, 0], [LEN + 6, -4, 0], [LEN + 6, WID + 8, 0], [-4, WID + 8, 0]])} fill={hero.groundShadow} />
              </Svg>
            </Animated.View>

            {/* light cast on the road */}
            <Animated.View style={[styles.canvasAbs, { left: castCentre[0] - 120, top: castCentre[1] - 40 }, redCastStyle]}>
              <GlowDisc id="roadRed" width={190} height={80} color={hero.lightRed} peak={0.55} />
            </Animated.View>
            <Animated.View style={[styles.canvasAbs, { left: castCentre[0] - 70, top: castCentre[1] - 40 }, blueCastStyle]}>
              <GlowDisc id="roadBlue" width={190} height={80} color={hero.lightBlue} peak={0.55} />
            </Animated.View>

            {/* headlight beams lead ahead of the nose, sweep with the tilt */}
            <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: `${nose[0]}px ${nose[1]}px` }, beamStyle]}>
              <Svg width={CANVAS_W} height={CANVAS_H}>
                <Defs>
                  <LinearGradient id="beam" gradientUnits="userSpaceOnUse" x1={nose[0]} y1={nose[1]} x2={P(-BEAM_LEN, WID / 2, 0)[0]} y2={P(-BEAM_LEN, WID / 2, 0)[1]}>
                    <Stop offset="0" stopColor={hero.headlight} stopOpacity={0.75} />
                    <Stop offset="1" stopColor={hero.headlight} stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                {[11, WID - 11].map((t) => (
                  <Polygon
                    key={t}
                    points={pts([[0, t - 3, 0], [0, t + 3, 0], [-BEAM_LEN, t + BEAM_HALF, 0], [-BEAM_LEN, t - BEAM_HALF, 0]])}
                    fill="url(#beam)"
                  />
                ))}
              </Svg>
            </Animated.View>

            {/* the body */}
            <Animated.View style={[StyleSheet.absoluteFill, bobStyle]}>
              <Svg width={CANVAS_W} height={CANVAS_H}>
                {body.map((sh, i) => (
                  <Polygon key={i} points={sh.points} fill={hero[sh.color]} opacity={sh.opacity} />
                ))}
              </Svg>

              {/* spinning wheel spokes, squashed into the side plane */}
              {wheelPos.map(([x, y], i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    left: x - WHEEL_R,
                    top: y - WHEEL_R,
                    width: WHEEL_R * 2,
                    height: WHEEL_R * 2,
                    transform: [{ skewY: `${-SKEW_DEG}deg` }, { scaleX: AX }],
                  }}
                >
                  <Animated.View style={[{ width: WHEEL_R * 2, height: WHEEL_R * 2 }, wheelStyle]}>
                    <Svg width={WHEEL_R * 2} height={WHEEL_R * 2} viewBox="0 0 30 30">
                      <Path d="M15 6V24M6 15H24M8.6 8.6L21.4 21.4M21.4 8.6L8.6 21.4" stroke={hero.roadLine} strokeWidth={1.6} />
                      <Circle cx={15} cy={15} r={3.2} fill={hero.ambulanceStripe} />
                      <Circle cx={15} cy={5} r={1.8} fill={hero.lightRed} />
                    </Svg>
                  </Animated.View>
                </View>
              ))}

              {/* red lamps and glow */}
              <Animated.View style={[StyleSheet.absoluteFill, redStyle]}>
                <Svg width={CANVAS_W} height={CANVAS_H}>
                  <Defs>
                    <RadialGradient id="lampRed" cx="50%" cy="50%" rx="50%" ry="50%">
                      <Stop offset="0" stopColor={hero.lightRed} stopOpacity={0.9} />
                      <Stop offset="1" stopColor={hero.lightRed} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>
                  <Circle cx={redLamp[0]} cy={redLamp[1]} r={42} fill="url(#lampRed)" />
                  {lamps.red.map((p) => (
                    <Polygon key={p} points={p} fill={hero.lightRed} />
                  ))}
                </Svg>
              </Animated.View>
              {/* blue lamps and glow */}
              <Animated.View style={[StyleSheet.absoluteFill, blueStyle]}>
                <Svg width={CANVAS_W} height={CANVAS_H}>
                  <Defs>
                    <RadialGradient id="lampBlue" cx="50%" cy="50%" rx="50%" ry="50%">
                      <Stop offset="0" stopColor={hero.lightBlue} stopOpacity={0.9} />
                      <Stop offset="1" stopColor={hero.lightBlue} stopOpacity={0} />
                    </RadialGradient>
                  </Defs>
                  <Circle cx={blueLamp[0]} cy={blueLamp[1]} r={42} fill="url(#lampBlue)" />
                  {lamps.blue.map((p) => (
                    <Polygon key={p} points={p} fill={hero.lightBlue} />
                  ))}
                </Svg>
              </Animated.View>
            </Animated.View>
          </View>
        </Animated.View>
      </Animated.View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  layer: { position: 'absolute', left: 0 },
  cast: { position: 'absolute' },
  canvasAbs: { position: 'absolute' },
});

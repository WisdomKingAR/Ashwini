// Ambulance model for the home hero. Pure geometry, no React, so it can be checked on its own.
// Oblique projection of a box on wheels, seen from the front left:
// s runs from the nose to the tail, t across the vehicle from its left side, h is height.

export const LEN = 150;
export const WID = 72;
export const AX = 0.72;
export const AY = 0.2;
export const TX = 0.72;
export const TY = 0.22;
export const X0 = 135;
export const Y0 = 140;
export const CANVAS_W = 250;
export const CANVAS_H = 166;
export const WHEEL_R = 15;
export const WHEEL_S = [34, 118];
export const BAR = { s0: 56, s1: 70, t0: 10, t1: 62, tm: 36, h0: 87, h1: 96 };
/**
 * One travel vector for the whole scene. The nose is at s = 0 and the tail at s = LEN, so the
 * ambulance drives toward decreasing s. On screen that is left and slightly down. Everything that
 * belongs to the ground (road marks, buildings, clouds) flows the other way, along BACK, and the
 * wheels roll forward at the road speed.
 */
export const BACK: [number, number] = [AX, -AY]; // screen shift per unit of s travelled
export const BEAM_LEN = 95;
export const BEAM_HALF = 14;

export type Pt3 = [number, number, number];
export type HeroKey =
  | 'ambulanceBody'
  | 'ambulanceStripe'
  | 'ambulanceCross'
  | 'shade'
  | 'sun'
  | 'glint'
  | 'tyre'
  | 'housing'
  | 'housingTop'
  | 'headlight'
  | 'roadLine';
export type Shape = { points: string; color: HeroKey; opacity?: number };

export const P = (s: number, t: number, h: number): [number, number] => [X0 + AX * s - TX * t, Y0 - AY * s - TY * t - h];
export const pts = (list: Pt3[]): string => list.map(([s, t, h]) => P(s, t, h).map((v) => v.toFixed(1)).join(',')).join(' ');

const side = (list: [number, number][]): Pt3[] => list.map(([s, h]) => [s, 0, h]);
const sideRect = (s: number, h: number, w: number, hh: number): Pt3[] =>
  side([[s, h], [s + w, h], [s + w, h + hh], [s, h + hh]]);
const sideDisc = (s: number, h: number, r: number): Pt3[] =>
  Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2;
    return [s + r * Math.cos(a), 0, h + r * Math.sin(a)] as Pt3;
  });
const front = (t0: number, t1: number, h0: number, h1: number): Pt3[] => [[0, t0, h0], [0, t1, h0], [0, t1, h1], [0, t0, h1]];

const SIDE_BODY: [number, number][] = [[0, 16], [0, 34], [24, 40], [50, 86], [LEN, 88], [LEN, 16]];

/** Body shapes in painter order. Shading is a dark overlay, so every colour stays a token. */
export function bodyShapes(): Shape[] {
  const out: Shape[] = [];
  const add = (list: Pt3[], color: HeroKey, opacity?: number) => out.push({ points: pts(list), color, opacity });

  // Left side
  add(side(SIDE_BODY), 'ambulanceBody');
  add(side(SIDE_BODY), 'shade', 0.14);
  add(sideRect(0, 24, LEN, 8), 'ambulanceStripe');
  add(side([[30, 52], [45, 78], [66, 78], [66, 52]]), 'shade');
  add(sideRect(76, 56, 18, 18), 'shade');
  add(sideRect(112, 46, 8, 24), 'ambulanceCross');
  add(sideRect(104, 54, 24, 8), 'ambulanceCross');
  add(side([[67.4, 16], [68.6, 16], [68.6, 86], [67.4, 86]]), 'shade', 0.4);
  WHEEL_S.forEach((s) => {
    add(sideDisc(s, WHEEL_R, WHEEL_R + 4), 'shade');
    add(sideDisc(s, WHEEL_R, WHEEL_R - 1), 'tyre');
    add(sideDisc(s, WHEEL_R, 9), 'roadLine', 0.25);
  });

  // Hood, windscreen, roof
  const hood: Pt3[] = [[0, 0, 34], [0, WID, 34], [24, WID, 40], [24, 0, 40]];
  add(hood, 'ambulanceBody');
  add(hood, 'shade', 0.06);
  const screen: Pt3[] = [[24, 0, 40], [24, WID, 40], [50, WID, 86], [50, 0, 86]];
  add(screen, 'ambulanceBody');
  add(screen, 'shade', 0.2);
  add([[27, 5, 45], [27, WID - 5, 45], [47, WID - 5, 80], [47, 5, 80]], 'shade');
  add([[27, 8, 45], [27, 24, 45], [47, 36, 80], [47, 20, 80]], 'glint', 0.7);
  const roof: Pt3[] = [[50, 0, 86], [50, WID, 86], [LEN, WID, 88], [LEN, 0, 88]];
  add(roof, 'ambulanceBody');
  add(roof, 'sun', 0.4); // warm daylight reflection on the roof

  // Front face
  add(front(0, WID, 16, 34), 'ambulanceBody');
  add(front(0, WID, 16, 34), 'shade', 0.3);
  add(front(0, WID, 24, 28), 'ambulanceStripe');
  add(front(0, WID, 16, 21), 'shade', 0.85);
  add(front(24, WID - 24, 29, 33), 'shade', 0.9);
  [5, WID - 17].forEach((t) => add(front(t, t + 12, 29, 33.5), 'headlight'));

  // Light bar housing
  const b = BAR;
  add([[b.s0, b.t0, b.h0], [b.s0, b.t1, b.h0], [b.s0, b.t1, b.h1], [b.s0, b.t0, b.h1]], 'housing');
  add([[b.s0, b.t0, b.h0], [b.s1, b.t0, b.h0], [b.s1, b.t0, b.h1], [b.s0, b.t0, b.h1]], 'housing');
  add([[b.s0, b.t0, b.h1], [b.s1, b.t0, b.h1], [b.s1, b.t1, b.h1], [b.s0, b.t1, b.h1]], 'housingTop');
  return out;
}

/** Lens polygons for the red and blue lamps, on the bar front and the left end. */
export function lampShapes(): { red: string[]; blue: string[] } {
  const b = BAR;
  const lo = b.h0 + 1;
  const hi = b.h1 - 1;
  return {
    red: [
      pts([[b.s0, b.t0, lo], [b.s0, b.tm, lo], [b.s0, b.tm, hi], [b.s0, b.t0, hi]]),
      pts([[b.s0 + 1, b.t0, lo], [b.s1 - 1, b.t0, lo], [b.s1 - 1, b.t0, hi], [b.s0 + 1, b.t0, hi]]),
    ],
    blue: [pts([[b.s0, b.tm, lo], [b.s0, b.t1, lo], [b.s0, b.t1, hi], [b.s0, b.tm, hi]])],
  };
}

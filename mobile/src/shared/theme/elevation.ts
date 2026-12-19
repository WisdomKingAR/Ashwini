import type { ViewStyle } from 'react-native';
import tokens from './tokens.json';

/**
 * The one place that builds soft tactile depth. Light comes from the top left:
 * a white highlight on the upper left edge and a soft dark shadow on the lower right.
 * Screens never write their own shadows. Shape, border and shadow always travel together,
 * so the edge of a control never depends on the shadow alone.
 */
const s = tokens.shadow;

type Level = 'low' | 'mid' | 'high';

const RAISED: Record<Level, string> = {
  low: `-2px -2px 5px ${s.light}, 2px 3px 7px ${s.darkSoft}`,
  mid: `-3px -3px 8px ${s.light}, 3px 4px 11px ${s.dark}`,
  high: `-4px -4px 12px ${s.light}, 5px 7px 18px ${s.dark}`,
};

/** A raised surface: a card, a button, an unselected chip, a badge. */
export function raised(level: Level = 'mid'): ViewStyle {
  return { boxShadow: RAISED[level] } as ViewStyle;
}

/** A sunken well: an input, the segmented track, a bar track. */
export function inset(): ViewStyle {
  return { boxShadow: `inset 2px 2px 5px ${s.inset}, inset -2px -2px 4px ${s.light}` } as ViewStyle;
}

/** A pressed in control: a selected chip, a button while held. Moves down 1px. */
export function pressed(): ViewStyle {
  return {
    boxShadow: `inset 2px 3px 6px ${s.inset}, inset -1px -1px 3px ${s.light}`,
    transform: [{ translateY: 1 }],
  } as ViewStyle;
}

/** The 1px top highlight on a raised teal button. */
export const TOP_HIGHLIGHT = 'rgba(255,255,255,0.45)';

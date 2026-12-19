import React from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';

export type IconName =
  | 'ambulance'
  | 'heart'
  | 'brain'
  | 'bolt'
  | 'hospital'
  | 'clock'
  | 'check'
  | 'cross'
  | 'info'
  | 'map'
  | 'home'
  | 'list'
  | 'bell'
  | 'shield'
  | 'route'
  | 'pulse'
  | 'alert'
  | 'chevron-right'
  | 'refresh';

export type IconProps = { name: IconName; size?: number; color?: string };

const DEFAULT_SIZE = 24;
const STROKE = 2;

function Glyph({ name }: { name: IconName }) {
  switch (name) {
    case 'ambulance':
      return (
        <>
          <Path d="M2 16V7h11v9M13 10h4l4 4v2h-2" />
          <Path d="M2 16h2M9 16h6" />
          <Circle cx="6.5" cy="17" r="2" />
          <Circle cx="17.5" cy="17" r="2" />
          <Path d="M7.5 9v4M5.5 11h4" />
        </>
      );
    case 'heart':
      return <Path d="M12 20s-8-4.6-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15.4 12 20 12 20z" />;
    case 'brain':
      return (
        <>
          <Path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V4.5A2.5 2.5 0 0 0 9 4z" />
          <Path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1" />
        </>
      );
    case 'bolt':
      return <Path d="M13 3L5 13h6l-1 8 8-10h-6z" />;
    case 'hospital':
      return (
        <>
          <Rect x="4" y="4" width="16" height="16" rx="2" />
          <Path d="M12 8v8M8 12h8" />
        </>
      );
    case 'clock':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 7v5l3 2" />
        </>
      );
    case 'check':
      return <Path d="M5 12.5l4.5 4.5L19 7.5" />;
    case 'cross':
      return <Path d="M6 6l12 12M18 6L6 18" />;
    case 'info':
      return (
        <>
          <Circle cx="12" cy="12" r="9" />
          <Path d="M12 11v6M12 7.5v.5" />
        </>
      );
    case 'map':
      return (
        <>
          <Path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z" />
          <Circle cx="12" cy="10" r="2" />
        </>
      );
    case 'home':
      return <Path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />;
    case 'list':
      return <Path d="M9 6h11M9 12h11M9 18h11M4.5 6h.5M4.5 12h.5M4.5 18h.5" />;
    case 'bell':
      return <Path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15zM10 21h4" />;
    case 'shield':
      return (
        <>
          <Path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z" />
          <Path d="M8.5 12l2.5 2.5 4.5-5" />
        </>
      );
    case 'route':
      return (
        <>
          <Circle cx="6" cy="18" r="2" />
          <Circle cx="18" cy="6" r="2" />
          <Path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" />
        </>
      );
    case 'pulse':
      return <Path d="M3 12h4l2-6 4 12 2-6h6" />;
    case 'alert':
      return (
        <>
          <Path d="M12 3l10 18H2z" />
          <Path d="M12 10v5M12 18v.5" />
        </>
      );
    case 'chevron-right':
      return <Path d="M9 5l7 7-7 7" />;
    case 'refresh':
      return <Path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6" />;
  }
}

export function Icon({ name, size = DEFAULT_SIZE, color }: IconProps) {
  const { colors } = useTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? colors.text}
      strokeWidth={STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...(Platform.OS === 'web' ? {} : { accessible: false, importantForAccessibility: 'no-hide-descendants' as const })}
    >
      <Glyph name={name} />
    </Svg>
  );
}

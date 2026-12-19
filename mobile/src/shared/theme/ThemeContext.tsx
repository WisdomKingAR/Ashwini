import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useFonts } from 'expo-font';
import { Figtree_600SemiBold, Figtree_700Bold } from '@expo-google-fonts/figtree';
import {
  NotoSans_400Regular,
  NotoSans_500Medium,
  NotoSans_700Bold,
} from '@expo-google-fonts/noto-sans';
import tokens from './tokens.json';

/** Light only. 'night' stays in the type so old call sites compile, but it is never served. */
export type ThemeMode = 'light' | 'night';

export type ThemeColors = (typeof tokens.color)['light'] & { hero: (typeof tokens.color)['hero'] };

export type TypeStyle = { size: number; lineHeight: number };

export type Theme = {
  mode: ThemeMode;
  colors: ThemeColors;
  fonts: typeof tokens.font;
  type: Record<'display' | 'title' | 'heading' | 'body' | 'label' | 'caption', TypeStyle>;
  space: Record<'1' | '2' | '3' | '4' | '5' | '6' | '7' | '8', number>;
  radius: typeof tokens.radius;
  size: typeof tokens.size;
  motion: typeof tokens.motion;
  reduceMotion: boolean;
};

function buildTheme(reduceMotion: boolean): Theme {
  return {
    mode: 'light',
    colors: { ...tokens.color.light, hero: tokens.color.hero },
    fonts: tokens.font,
    type: tokens.type,
    space: tokens.space,
    radius: tokens.radius,
    size: tokens.size,
    motion: tokens.motion,
    reduceMotion,
  };
}

const ThemeContext = createContext<Theme>(buildTheme(false));

export type ThemeProviderProps = {
  children: React.ReactNode;
  /** Ignored. The app is light only and never follows the phone colour scheme. */
  override?: ThemeMode;
};

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    try {
      AccessibilityInfo.isReduceMotionEnabled()
        .then((v) => {
          if (active) setReduceMotion(v);
        })
        .catch(() => {});
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
      return () => {
        active = false;
        sub.remove();
      };
    } catch {
      return () => {
        active = false;
      };
    }
  }, []);

  const value = useMemo(() => buildTheme(reduceMotion), [reduceMotion]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** Loads bundled fonts. If loading fails the app still renders with system fonts. */
export function useAppFonts(): [boolean, Error | null] {
  const [loaded, error] = useFonts({
    Figtree_600SemiBold,
    Figtree_700Bold,
    NotoSans_400Regular,
    NotoSans_500Medium,
    NotoSans_700Bold,
  });
  return [loaded, error];
}

export { tokens };

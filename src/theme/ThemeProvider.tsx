import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import {
  ColorTokens,
  darkColors,
  Elevation,
  elevationDark,
  elevationLight,
  dropDark,
  dropLight,
  insetDark,
  insetLight,
  iconSize,
  lightColors,
  motion,
  radius,
  space,
  touchTarget,
  typography,
  TypeStyle,
  TypeVariant,
} from './tokens';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedMode = 'light' | 'dark';

export interface AppTheme {
  mode: ResolvedMode;
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
  colors: ColorTokens;
  typography: Record<TypeVariant, TypeStyle>;
  space: typeof space;
  radius: typeof radius;
  iconSize: typeof iconSize;
  touchTarget: number;
  motion: typeof motion;
  elevation: Record<0 | 1 | 2 | 3, Elevation>;
  /** Pressed-in soft surface shadow. */
  inset: string;
  /** Drop shadow for coloured objects such as covers and shelves. */
  drop: string;
}

const ThemeContext = createContext<AppTheme | null>(null);

/**
 * Light and dark themes share one token set. The user can pick System, Light or Dark;
 * the preference is held in memory for M2 (persistence arrives with local storage in M5).
 */
export function ThemeProvider({ children, initial = 'system' }: { children: React.ReactNode; initial?: ThemePreference }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>(initial);

  const mode: ResolvedMode = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;

  const value = useMemo<AppTheme>(
    () => ({
      mode,
      preference,
      setPreference,
      colors: mode === 'dark' ? darkColors : lightColors,
      typography,
      space,
      radius,
      iconSize,
      touchTarget,
      motion,
      elevation: mode === 'dark' ? elevationDark : elevationLight,
      inset: mode === 'dark' ? insetDark : insetLight,
      drop: mode === 'dark' ? dropDark : dropLight,
    }),
    [mode, preference],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used inside ThemeProvider');
  return ctx;
}


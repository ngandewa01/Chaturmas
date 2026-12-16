import { Easing } from 'react-native-reanimated';

/**
 * Design tokens for Sampurn Chaturmas (M2).
 * Brand values come from the M2 brief. Derived values (marked "derived")
 * were chosen so text pairs meet WCAG AA (4.5:1 body text, 3:1 large text and UI).
 * Contrast is enforced by src/__tests__/tokens.test.ts.
 */

export interface ColorTokens {
  primary: string;
  primaryLight: string;
  accent: string; // antique gold: decoration, borders, icons, progress
  accentDark: string; // gold dark: pressed states
  accentText: string; // derived: gold-toned text that passes 4.5:1 on the background
  background: string; // reading background (ivory in light)
  surface: string; // cards, sheets
  surfaceMuted: string; // paper: inset panels, placeholders
  text: string;
  textSecondary: string;
  textOnPrimary: string;
  templeGreen: string; // devotional accent (daily devotion card)
  error: string;
  border: string; // derived: hairline
  overlay: string;
  shelfGold: string; // translucent acrylic shelf, gold
  shelfBlue: string; // translucent acrylic shelf, royal blue (derived, softened)
  shelfGloss: string; // top highlight on a shelf
  shelfScrew: string; // screw heads at shelf ends
}

export const lightColors: ColorTokens = {
  primary: '#172D59',
  primaryLight: '#29477A',
  accent: '#D6AE65',
  accentDark: '#B68A42',
  accentText: '#7A5A1E',
  background: '#FFF9EF',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EBDD',
  text: '#302A26',
  textSecondary: '#756B61',
  textOnPrimary: '#FFF9EF',
  templeGreen: '#526F59',
  error: '#B54747',
  border: '#E2D6C0',
  overlay: 'rgba(23, 45, 89, 0.45)',
  shelfGold: 'rgba(214, 174, 101, 0.82)',
  shelfBlue: 'rgba(84, 122, 190, 0.78)',
  shelfGloss: 'rgba(255, 255, 255, 0.38)',
  shelfScrew: 'rgba(255, 255, 255, 0.85)',
};

export const darkColors: ColorTokens = {
  primary: '#29477A',
  primaryLight: '#3A5C93',
  accent: '#D6AE65',
  accentDark: '#E7C487',
  accentText: '#E7C487',
  background: '#0F1A33',
  surface: '#172545',
  surfaceMuted: '#1E2F55',
  text: '#F3EBDD',
  textSecondary: '#B9B0A3',
  textOnPrimary: '#FFF9EF',
  templeGreen: '#8DB095',
  error: '#E07A7A',
  border: '#33466E',
  overlay: 'rgba(0, 0, 0, 0.6)',
  // Dark: lower alpha and softer hue so the acrylic doesn't glow.
  shelfGold: 'rgba(231, 196, 135, 0.72)',
  shelfBlue: 'rgba(120, 150, 205, 0.55)',
  shelfGloss: 'rgba(255, 255, 255, 0.14)',
  shelfScrew: 'rgba(255, 255, 255, 0.5)',
};

/** Font family names registered by @expo-google-fonts in app/_layout.tsx. */
export const fontFamily = {
  serifRegular: 'NotoSerifDevanagari_400Regular',
  serifSemiBold: 'NotoSerifDevanagari_600SemiBold',
  sansRegular: 'NotoSansDevanagari_400Regular',
  sansMedium: 'NotoSansDevanagari_500Medium',
  sansSemiBold: 'NotoSansDevanagari_600SemiBold',
} as const;

export type TypeVariant = 'display' | 'title' | 'heading' | 'body' | 'readerBody' | 'label' | 'caption';

export interface TypeStyle {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
}

/**
 * Line heights are generous: Devanagari matras and upper marks need room,
 * so body line-height is about 1.6-1.75x the font size and nothing is clipped.
 */
export const typography: Record<TypeVariant, TypeStyle> = {
  display: { fontFamily: fontFamily.serifSemiBold, fontSize: 32, lineHeight: 50 },
  title: { fontFamily: fontFamily.serifSemiBold, fontSize: 24, lineHeight: 40 },
  heading: { fontFamily: fontFamily.sansSemiBold, fontSize: 18, lineHeight: 30 },
  body: { fontFamily: fontFamily.sansRegular, fontSize: 16, lineHeight: 28 },
  readerBody: { fontFamily: fontFamily.serifRegular, fontSize: 18, lineHeight: 34 },
  label: { fontFamily: fontFamily.sansMedium, fontSize: 14, lineHeight: 22 },
  caption: { fontFamily: fontFamily.sansRegular, fontSize: 13, lineHeight: 22 },
};

/** Reader-only settings bounds (M1: adjustable font size and spacing). */
export const readerSettings = {
  fontSizes: [16, 18, 20, 22, 24, 26],
  lineSpacing: [1.6, 1.8, 2.0],
  defaultFontSize: 18,
  defaultLineSpacing: 1.8,
} as const;

/** Spacing scale on a 4 px base with 8 px rhythm for layout. */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  xxxl: 48,
  huge: 64,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 999,
} as const;

export const iconSize = {
  sm: 16,
  md: 20,
  lg: 24,
  xl: 32,
} as const;

/** Touch targets are never smaller than 48 px (M2 accessibility). */
export const touchTarget = 48;

export const motion = {
  durationFast: 120,
  durationBase: 200,
  durationSlow: 320,
  /** Standard ease-out for UI state; no bounce or overshoot. */
  easing: Easing.bezier(0.2, 0, 0, 1),
  /** Press feedback scale; never below 0.95. */
  pressScale: 0.97,
} as const;

export interface Elevation {
  shadowColor: string;
  shadowOffset: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
  elevation: number;
}

/** Shadows are tinted, never black. Dark theme shows elevation with surfaces instead. */
export const elevation: Record<0 | 1 | 2 | 3, Elevation> = {
  0: { shadowColor: '#0F1E4A', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
  1: { shadowColor: '#0F1E4A', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  2: { shadowColor: '#0F1E4A', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 16, elevation: 4 },
  3: { shadowColor: '#0F1E4A', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.08, shadowRadius: 32, elevation: 8 },
};

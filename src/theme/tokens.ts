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
  ink: string; // icons and blue text on surfaces; primary in light, lightened in dark for contrast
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
  shelfOrange: string; // translucent acrylic shelf, orange (from the reference)
  shelfBlue: string; // translucent acrylic shelf, sky blue (from the reference)
  shelfGloss: string; // top highlight on a shelf
  shelfScrew: string; // screw heads at shelf ends
}

export const lightColors: ColorTokens = {
  primary: '#172D59',
  primaryLight: '#29477A',
  ink: '#172D59',
  accent: '#D6AE65',
  accentDark: '#B68A42',
  accentText: '#7A5A1E',
  // Soft UI: cards share the page colour and are shaped by light and shadow, not borders.
  background: '#EFE9DF',
  surface: '#EFE9DF',
  surfaceMuted: '#E6DFD3',
  text: '#302A26',
  textSecondary: '#655B51',
  textOnPrimary: '#FFF9EF',
  templeGreen: '#526F59',
  error: '#A33D3D',
  border: '#E2D6C0',
  overlay: 'rgba(23, 45, 89, 0.45)',
  shelfOrange: 'rgba(247, 166, 64, 0.82)',
  shelfBlue: 'rgba(86, 170, 240, 0.8)',
  shelfGloss: 'rgba(255, 255, 255, 0.38)',
  shelfScrew: 'rgba(255, 255, 255, 0.85)',
};

export const darkColors: ColorTokens = {
  primary: '#29477A',
  primaryLight: '#3A5C93',
  ink: '#A9BEE6',
  accent: '#D6AE65',
  accentDark: '#E7C487',
  accentText: '#E7C487',
  background: '#18233F',
  surface: '#18233F',
  surfaceMuted: '#121B33',
  text: '#F3EBDD',
  textSecondary: '#B9B0A3',
  textOnPrimary: '#FFF9EF',
  templeGreen: '#8DB095',
  error: '#E07A7A',
  border: '#33466E',
  overlay: 'rgba(0, 0, 0, 0.6)',
  // Dark: lower alpha and softer hue so the acrylic doesn't glow.
  shelfOrange: 'rgba(240, 170, 90, 0.7)',
  shelfBlue: 'rgba(110, 175, 235, 0.62)',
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
  /** Ready-made combinations of text size and line spacing (as in a Kindle's themes). */
  presets: [
    { key: 'compact', label: 'दाट', fontSize: 16, lineSpacing: 1.6 },
    { key: 'standard', label: 'सामान्य', fontSize: 18, lineSpacing: 1.8 },
    { key: 'large', label: 'मोठे', fontSize: 22, lineSpacing: 1.8 },
    { key: 'lowVision', label: 'कमी दृष्टी', fontSize: 26, lineSpacing: 2.0 },
  ],
} as const;

/** The two Devanagari faces already bundled with the app: a book serif and a plain sans. */
export const readerFonts = {
  serif: { label: 'पुस्तकी', family: fontFamily.serifRegular },
  sans: { label: 'साधा', family: fontFamily.sansRegular },
} as const;
export type ReaderFontKey = keyof typeof readerFonts;

/** Book paper for the reader. Text and muted text pass WCAG AA on each page colour (see tokens.test). */
export interface Paper {
  label: string;
  page: string; // the leaf
  edge: string; // stacked page edges behind the leaf
  text: string;
  muted: string; // running head, page number
  gutter: string; // shade towards the spine
}

export const paperThemes = {
  cream: { label: 'कागद', page: '#FBF4E4', edge: '#EADFC6', text: '#2E2721', muted: '#6E6255', gutter: 'rgba(90, 64, 30, 0.22)' },
  sepia: { label: 'जुना कागद', page: '#F1E1C0', edge: '#DECA9F', text: '#3A2C1C', muted: '#6B5638', gutter: 'rgba(90, 60, 20, 0.3)' },
  night: { label: 'रात्र', page: '#1E2740', edge: '#141B30', text: '#EDE3D1', muted: '#B3A994', gutter: 'rgba(0, 0, 0, 0.5)' },
} satisfies Record<string, Paper>;
export type PaperKey = keyof typeof paperThemes;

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
  /** Soft UI: a dark shadow below-right and a light one above-left (boxShadow works on iOS, Android and web). */
  boxShadow: string;
}

const none = { shadowColor: 'transparent', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 };

/** Soft (neumorphic) elevation. Higher = further offset and wider blur, never darker. */
export const elevationLight: Record<0 | 1 | 2 | 3, Elevation> = {
  0: { ...none, boxShadow: 'none' },
  1: { ...none, boxShadow: '4px 4px 10px rgba(160, 144, 122, 0.38), -4px -4px 10px rgba(255, 255, 255, 0.9)' },
  2: { ...none, boxShadow: '8px 8px 18px rgba(160, 144, 122, 0.4), -8px -8px 18px rgba(255, 255, 255, 0.9)' },
  3: { ...none, boxShadow: '12px 12px 28px rgba(160, 144, 122, 0.42), -10px -10px 24px rgba(255, 255, 255, 0.9)' },
};

export const elevationDark: Record<0 | 1 | 2 | 3, Elevation> = {
  0: { ...none, boxShadow: 'none' },
  1: { ...none, boxShadow: '4px 4px 10px rgba(4, 8, 20, 0.55), -4px -4px 10px rgba(255, 255, 255, 0.04)' },
  2: { ...none, boxShadow: '8px 8px 18px rgba(4, 8, 20, 0.6), -8px -8px 18px rgba(255, 255, 255, 0.05)' },
  3: { ...none, boxShadow: '12px 12px 28px rgba(4, 8, 20, 0.6), -10px -10px 24px rgba(255, 255, 255, 0.05)' },
};

/** Pressed-in soft surface: search fields, tracks, the selected tab well. */
export const insetLight = 'inset 3px 3px 7px rgba(160, 144, 122, 0.4), inset -3px -3px 7px rgba(255, 255, 255, 0.9)';
export const insetDark = 'inset 3px 3px 7px rgba(4, 8, 20, 0.6), inset -3px -3px 7px rgba(255, 255, 255, 0.05)';

/** Soft drop shadow for coloured objects (covers, acrylic shelves): contact + ambient, no light side. */
export const dropLight = '0px 2px 4px rgba(60, 40, 20, 0.14), 0px 12px 24px rgba(60, 40, 20, 0.18)';
export const dropDark = '0px 2px 4px rgba(0, 0, 0, 0.35), 0px 12px 24px rgba(0, 0, 0, 0.4)';

/** Cover colours for generated placeholder covers (ivory text passes 4.5:1 on each). */
export const coverColors = ['#172D59', '#A24E2B', '#526F59', '#6E2C3E', '#7A5E26', '#2E5E73'] as const;

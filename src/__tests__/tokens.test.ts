import { contrastRatio } from '@/theme/contrast';
import { darkColors, lightColors, motion, paperThemes, readerSettings, space, touchTarget, typography } from '@/theme/tokens';

const AA_TEXT = 4.5;
const AA_LARGE_OR_UI = 3;

describe('colour contrast (WCAG AA)', () => {
  it.each([
    ['light body text on background', lightColors.text, lightColors.background, AA_TEXT],
    ['light secondary text on background', lightColors.textSecondary, lightColors.background, AA_TEXT],
    ['light secondary text on surface', lightColors.textSecondary, lightColors.surface, AA_TEXT],
    ['light accent text on background', lightColors.accentText, lightColors.background, AA_TEXT],
    ['light text on primary button', lightColors.textOnPrimary, lightColors.primary, AA_TEXT],
    ['light error text on background', lightColors.error, lightColors.background, AA_TEXT],
    ['light temple green text on surface', lightColors.templeGreen, lightColors.surface, AA_TEXT],
    ['light gold outline on background (UI)', lightColors.accentText, lightColors.background, AA_LARGE_OR_UI],
    ['dark body text on background', darkColors.text, darkColors.background, AA_TEXT],
    ['dark secondary text on surface', darkColors.textSecondary, darkColors.surface, AA_TEXT],
    ['dark accent text on background', darkColors.accentText, darkColors.background, AA_TEXT],
    ['dark text on primary button', darkColors.textOnPrimary, darkColors.primary, AA_TEXT],
    ['dark error text on background', darkColors.error, darkColors.background, AA_TEXT],
  ])('%s ≥ %p:1', (_label, fg, bg, min) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
  });
});

describe('typography', () => {
  it('gives Devanagari body text enough line height to avoid clipped matras', () => {
    for (const key of ['body', 'readerBody', 'title', 'display'] as const) {
      const t = typography[key];
      expect(t.lineHeight / t.fontSize).toBeGreaterThanOrEqual(1.5);
    }
  });

  it('keeps the reader font size and spacing options in a sane range', () => {
    expect(Math.min(...readerSettings.fontSizes)).toBeGreaterThanOrEqual(16);
    expect(Math.max(...readerSettings.fontSizes)).toBeLessThanOrEqual(26);
    expect(readerSettings.lineSpacing).toEqual([1.6, 1.8, 2.0]);
  });
});

describe('spacing and touch', () => {
  it('uses a 4 px base scale', () => {
    for (const value of Object.values(space)) expect(value % 4).toBe(0);
  });

  it('keeps touch targets at least 48 px', () => {
    expect(touchTarget).toBeGreaterThanOrEqual(48);
  });

  it('keeps press feedback subtle (never shrinks below 0.95)', () => {
    expect(motion.pressScale).toBeGreaterThanOrEqual(0.95);
  });
});

describe('reader paper', () => {
  it.each(Object.entries(paperThemes))('%s page keeps text and muted text at WCAG AA', (_, paper) => {
    expect(contrastRatio(paper.text, paper.page)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(paper.muted, paper.page)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('ink', () => {
  it.each([['light', lightColors], ['dark', darkColors]] as const)('%s ink passes 4.5:1 on background and surface', (_, c) => {
    expect(contrastRatio(c.ink, c.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.ink, c.surface)).toBeGreaterThanOrEqual(4.5);
  });
});

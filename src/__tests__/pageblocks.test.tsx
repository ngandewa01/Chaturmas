import React from 'react';
import { render } from '@testing-library/react-native';
import { PageBlocks } from '@/components/PageBlocks';
import { BOOK_MANIFEST, BookManifest } from '@/content/pageManifest';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { paperThemes } from '@/theme/tokens';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// ARTIFICIAL TEST CONTENT only (see src/content/testSource.ts): two chapters, nested sections, a list, a verse-like
// block, an editorial note and a placeholder, on five pages.
const paper = paperThemes.cream;
type Json = { props?: Record<string, unknown>; children?: (Json | string)[] | null } | string;
const idsIn = (node: Json | Json[] | null, out: string[] = []): string[] => {
  if (!node || typeof node === 'string') return out;
  if (Array.isArray(node)) {
    node.forEach((n) => idsIn(n, out));
    return out;
  }
  for (const key of ['testID', 'nativeID'] as const) {
    const v = node.props?.[key];
    if (typeof v === 'string' && v.startsWith('block-')) out.push(v.slice(6));
  }
  (node.children ?? []).forEach((c) => idsIn(c, out));
  return out;
};
const draw = (index: number, over: Partial<React.ComponentProps<typeof PageBlocks>> = {}) =>
  render(
    <ThemeProvider initial="light">
      <PageBlocks manifest={BOOK_MANIFEST} index={index} paper={paper} fontSize={18} lineSpacing={1.8} fontKey="serif" {...over} />
    </ThemeProvider>,
  );
const sizeOf = (q: Awaited<ReturnType<typeof draw>>, text: string) => {
  const style = Object.assign({}, ...[q.getByText(text).props.style].flat(Infinity).filter(Boolean));
  return style.fontSize as number;
};

describe('the reader draws the generated pages', () => {
  it('draws every block of every page, in order, and nothing else', async () => {
    const drawn: string[] = [];
    for (let i = 0; i < BOOK_MANIFEST.pages.length; i++) {
      const q = await draw(i);
      const ids = idsIn(q.toJSON() as Json | Json[] | null);
      expect(ids).toEqual(BOOK_MANIFEST.pages[i].blocks); // this page: its own blocks, in its own order
      drawn.push(...ids);
      await q.unmount();
    }
    expect(drawn).toEqual(BOOK_MANIFEST.source); // the whole book once: none omitted, none repeated
  });

  it('gives chapter, section and sub-section headings their own sizes, and chapter 2 starts on its own page', async () => {
    const m = BOOK_MANIFEST;
    const chapterHeadingPages = m.pages.filter((p) => m.blocks[p.blocks[0]].kind === 'heading' && m.blocks[p.blocks[0]].level === 1).map((p) => p.id);
    expect(chapterHeadingPages).toEqual(['main.p001', 'main.p004']);
    const p1 = await draw(0);
    expect(sizeOf(p1, 'चाचणी प्रकरण १ (नमुना)')).toBe(23); // 18 x 1.25
    const p2 = await draw(1);
    expect(sizeOf(p2, 'चाचणी विभाग अ')).toBe(20); // 18 x 1.12
    const p3 = await draw(2);
    expect(sizeOf(p3, 'चाचणी उपविभाग')).toBe(18); // sub-section: the text size
    const p4 = await draw(3);
    expect(p4.getByText('चाचणी प्रकरण २ (नमुना)')).toBeTruthy();
  });

  it('keeps each paragraph whole and on its own page', async () => {
    const q = await draw(1);
    expect(q.getByText('चाचणी परिच्छेद दोन. वेगळ्या पानावरील वेगळा कृत्रिम परिच्छेद.')).toBeTruthy();
    expect(q.queryByText(/चाचणी परिच्छेद एक/)).toBeNull();
  });

  it('draws a numbered list with Devanagari numerals, one row per item', async () => {
    const q = await draw(1);
    ['१.', '२.', '३.'].forEach((n) => expect(q.getByText(n)).toBeTruthy());
    ['चाचणी मुद्दा एक', 'चाचणी मुद्दा दोन', 'चाचणी मुद्दा तीन'].forEach((t) => expect(q.getByText(t)).toBeTruthy());
  });

  it('draws verse lines as separate lines, set apart from paragraphs', async () => {
    const q = await draw(2);
    expect(q.getByText('चाचणी ओळ एक — कृत्रिम')).toBeTruthy();
    expect(q.getByText('चाचणी ओळ दोन — कृत्रिम')).toBeTruthy();
  });

  it('sets an editorial note apart from book text and labels it', async () => {
    const q = await draw(2);
    expect(q.getByText('संपादकीय टीप')).toBeTruthy();
    const note = q.getByLabelText(/संपादकीय टीप: /);
    expect(note).toBeTruthy();
    const noteText = q.getByText('ही चाचणीसाठीची कृत्रिम संपादकीय टीप आहे; ती पुस्तकाचा भाग नाही.');
    const colour = Object.assign({}, ...[noteText.props.style].flat(Infinity).filter(Boolean)).color;
    expect(colour).toBe(paper.muted); // muted, where book text is paper.text
    expect(colour).not.toBe(paper.text);
  });

  it('draws the test placeholder and labels every page of a test source as test content', async () => {
    const q = await draw(3);
    expect(q.getByText(/येथे परवानगी मिळालेला मूळ मजकूर दाखवला जाईल/)).toBeTruthy();
    expect(q.getByTestId('test-label').props.children).toMatch(/नमुना पान ४/);
    const real: BookManifest = { ...BOOK_MANIFEST, isTestContent: false };
    const r = await render(
      <ThemeProvider initial="light">
        <PageBlocks manifest={real} index={0} paper={paper} fontSize={18} lineSpacing={1.8} fontKey="serif" />
      </ThemeProvider>,
    );
    expect(r.queryByTestId('test-label')).toBeNull();
  });

  it('never silently omits a block it cannot draw', async () => {
    const m: BookManifest = JSON.parse(JSON.stringify(BOOK_MANIFEST));
    m.blocks['main.b001'] = { id: 'main.b001', kind: 'table' as never };
    const q = await render(
      <ThemeProvider initial="light">
        <PageBlocks manifest={m} index={0} paper={paper} fontSize={18} lineSpacing={1.8} fontKey="serif" />
      </ThemeProvider>,
    );
    expect(q.getByText('[असमर्थित घटक: table]')).toBeTruthy();
    expect(idsIn(q.toJSON() as Json | Json[] | null)).toEqual(m.pages[0].blocks);
  });

  it('reflows inside the page when the size or face changes, without changing what the page holds', async () => {
    for (let i = 0; i < BOOK_MANIFEST.pages.length; i++) {
      const small = idsIn((await draw(i, { fontSize: 16, lineSpacing: 1.6 })).toJSON() as Json | Json[] | null);
      const big = idsIn((await draw(i, { fontSize: 26, lineSpacing: 2, fontKey: 'sans' })).toJSON() as Json | Json[] | null);
      expect(big).toEqual(small);
      expect(big).toEqual(BOOK_MANIFEST.pages[i].blocks);
    }
    const q = await draw(1, { fontSize: 26, lineSpacing: 2, fontKey: 'sans' });
    expect(sizeOf(q, 'चाचणी विभाग अ')).toBe(29); // headings follow the size
    expect(sizeOf(q, 'चाचणी परिच्छेद दोन. वेगळ्या पानावरील वेगळा कृत्रिम परिच्छेद.')).toBe(26);
  });

  it('generates no empty page', () => {
    for (const p of BOOK_MANIFEST.pages) expect(p.blocks.length).toBeGreaterThan(0);
  });
});

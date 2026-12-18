import React from 'react';
import { render } from '@testing-library/react-native';
import { PageBlocks } from '@/components/PageBlocks';
import { chooseSource } from '@/content/activeSource';
import { loadRealSource } from '@/content/realSource';
import { contentsItems } from '@/content/contents';
import { buildPageManifest } from '@/content/buildPages';
import { validateManifest } from '@/content/pageManifest';
import { validateForRelease } from '@/content/validateSource';
import { TEST_SOURCE } from '@/content/testSource';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { paperThemes } from '@/theme/tokens';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

describe('choosing the source', () => {
  it('is the artificial test source unless a preview build asks for the real files', () => {
    expect(chooseSource(undefined)).toBe(TEST_SOURCE);
    expect(chooseSource('')).toBe(TEST_SOURCE);
    expect(chooseSource('test')).toBe(TEST_SOURCE);
    expect(chooseSource('real').isTestContent).toBe(false);
  });
});

describe('the real files in content/book (unreviewed preview)', () => {
  const source = loadRealSource();
  const manifest = buildPageManifest(source);

  it('build sound pages: the contents page is one page, main.fm.p5', () => {
    expect(validateManifest(manifest)).toEqual([]);
    expect(manifest.pages.map((p) => p.id)).toEqual(['main.fm.p5']);
    expect(manifest.isTestContent).toBe(false);
  });

  it('are refused for release until pages are verified, so every page is marked as a preview', () => {
    expect(validateForRelease(source).map((i) => i.code)).toEqual(['unverified-page']);
    expect(manifest.unreleased).toBe(true);
  });

  it('draw the headings, the contents table (46 entries) and the preview caption', async () => {
    const q = await render(
      <ThemeProvider initial="light">
        <PageBlocks manifest={manifest} index={0} paper={paperThemes.cream} fontSize={18} lineSpacing={1.8} fontKey="serif" />
      </ThemeProvider>,
    );
    for (const t of ['अनुक्रमणिका', 'भाग पहिला', 'स्तोत्रे', 'करुणात्रिपदी', '११८', 'कालभैरवाष्टक', '१५६', 'अकरावा अध्याय']) expect(q.getByText(t)).toBeTruthy();
    expect(q.getByTestId('preview-label')).toBeTruthy();
    expect(q.queryByTestId('test-label')).toBeNull();
    expect(manifest.blocks['main.fm.b1'].entries).toHaveLength(46);
  });
});

describe('the contents as data', () => {
  const manifest = buildPageManifest(loadRealSource());
  it('lists every entry in order with its printed page, and none can be opened until its page is in the app', () => {
    const items = contentsItems(manifest);
    expect(items).toHaveLength(46);
    expect(items[0]).toEqual({ title: 'नित्यक्रम', page: '१', pageId: undefined });
    expect(items[9]).toEqual({ title: 'अकरावा अध्याय', page: undefined, pageId: undefined }); // the book gives it no page of its own
    expect(items.every((i) => i.pageId === undefined)).toBe(true);
  });
  it('opens an entry once a page with that printed number exists', () => {
    const withPage = { ...manifest, pages: [...manifest.pages, { id: 'main.p001', chapterId: 'main.fm', label: '१', blocks: [] }] };
    const items = contentsItems(withPage);
    expect(items[0].pageId).toBe('main.p001');
    expect(items[4].pageId).toBeUndefined();
  });
});

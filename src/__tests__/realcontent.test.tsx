import React from 'react';
import { render } from '@testing-library/react-native';
import { PageBlocks } from '@/components/PageBlocks';
import { chooseSource } from '@/content/activeSource';
import { loadRealSource } from '@/content/realSource';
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

  it('draw the headings, all 46 entries and the preview caption', async () => {
    const q = await render(
      <ThemeProvider initial="light">
        <PageBlocks manifest={manifest} index={0} paper={paperThemes.cream} fontSize={18} lineSpacing={1.8} fontKey="serif" />
      </ThemeProvider>,
    );
    for (const t of ['अनुक्रमणिका', 'भाग पहिला', 'स्तोत्रे', 'करुणात्रिपदी — ११८', 'कालभैरवाष्टक — १५६', 'अकरावा अध्याय']) expect(q.getByText(t)).toBeTruthy();
    expect(q.getByTestId('preview-label')).toBeTruthy();
    expect(q.queryByTestId('test-label')).toBeNull();
    const list = manifest.blocks['main.fm.b1'];
    expect(list.lines).toHaveLength(46);
  });
});

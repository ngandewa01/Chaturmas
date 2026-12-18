import { chooseSource } from '@/content/activeSource';
import { loadRealSource } from '@/content/realSource';
import { leavesOf, resolveIndex } from '@/content/bookIndex';
import { buildPageManifest } from '@/content/buildPages';
import { validateManifest } from '@/content/pageManifest';
import { validateForRelease } from '@/content/validateSource';
import { TEST_SOURCE } from '@/content/testSource';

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

  it('build a sound manifest with no reader pages yet: the printed contents is the index, not a page', () => {
    expect(validateManifest(manifest)).toEqual([]);
    expect(manifest.pages).toEqual([]);
    expect(manifest.chapters).toEqual([]);
    expect(manifest.isTestContent).toBe(false);
  });

  it('are refused for release until pages are verified, so the app marks itself as a preview', () => {
    expect(validateForRelease(source).map((i) => i.code)).toEqual(['unverified-page']);
    expect(manifest.unreleased).toBe(true);
  });

  it('keep the index in the source\'s own nesting: a part, a section, then the 46 entries as printed', () => {
    expect(manifest.index).toHaveLength(1);
    const [part] = manifest.index!;
    expect(part).toMatchObject({ id: 'main.fm.s1', title: 'भाग पहिला' });
    expect(part.children).toHaveLength(1);
    const [section] = part.children!;
    expect(section).toMatchObject({ id: 'main.fm.s1a', title: 'स्तोत्रे' });
    expect(section.children).toHaveLength(46);
    expect(section.children![0]).toEqual({ id: 'main.fm.b1#0', title: 'नित्यक्रम', page: '१' });
    expect(section.children![9]).toEqual({ id: 'main.fm.b1#9', title: 'अकरावा अध्याय' }); // the book gives it no page of its own
    expect(section.children![45]).toMatchObject({ title: 'कालभैरवाष्टक', page: '१५६' });
  });
});

describe('the real index against the pages', () => {
  const manifest = buildPageManifest(loadRealSource());
  it('has no entry that can be opened until its page is in the app', () => {
    const items = resolveIndex(manifest);
    expect(leavesOf(items)).toHaveLength(46);
    expect(leavesOf(items).every((i) => i.pageId === undefined)).toBe(true);
  });
  it('opens an entry once a page with that printed number exists', () => {
    const withPage = { ...manifest, pages: [{ id: 'main.p001', chapterId: 'main.ch1', label: '१', blocks: [] }] };
    const leaves = leavesOf(resolveIndex(withPage));
    expect(leaves[0].pageId).toBe('main.p001');
    expect(leaves[4].pageId).toBeUndefined();
  });
});

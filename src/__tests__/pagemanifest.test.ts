import { BookManifest, PLACEHOLDER_MANIFEST, detectOverflow, pageIndexOf, validateManifest } from '@/content/pageManifest';

const clone = (): BookManifest => JSON.parse(JSON.stringify(PLACEHOLDER_MANIFEST));

describe('page manifest', () => {
  it('the placeholder manifest is sound, with stable ids in explicit order', () => {
    expect(validateManifest(PLACEHOLDER_MANIFEST)).toEqual([]);
    expect(PLACEHOLDER_MANIFEST.pages.map((p) => p.id)).toEqual(['main.p001', 'main.p002', 'main.p003']);
    expect(pageIndexOf(PLACEHOLDER_MANIFEST, 'main.p002')).toBe(1);
    expect(pageIndexOf(PLACEHOLDER_MANIFEST, 'nope')).toBe(-1);
  });

  it('detects omitted content', () => {
    const m = clone();
    m.pages[2].blocks = [];
    m.pages.pop();
    expect(validateManifest(m).join(' ')).toMatch(/main\.b003 is missing from every page/);
  });

  it('detects duplicated content', () => {
    const m = clone();
    m.pages[1].blocks.push('main.b001');
    expect(validateManifest(m).join(' ')).toMatch(/main\.b001 is on both main\.p001 and main\.p002/);
  });

  it('detects reordered pages and unknown blocks', () => {
    const m = clone();
    m.pages.reverse();
    expect(validateManifest(m).join(' ')).toMatch(/do not keep the source order/);
    const n = clone();
    n.pages[0].blocks = ['main.zzz'];
    expect(validateManifest(n).join(' ')).toMatch(/unknown block main\.zzz/);
  });

  it('detects duplicate page ids, empty pages and chapters out of order', () => {
    const m = clone();
    m.pages[1].id = 'main.p001';
    expect(validateManifest(m).join(' ')).toMatch(/duplicate page id main\.p001/);
    const e = clone();
    e.pages[0].blocks = [];
    expect(validateManifest(e).join(' ')).toMatch(/page main\.p001 is empty/);
    const c = clone();
    c.chapters.push({ id: 'main.c02', title: 'दुसरा' });
    c.pages[0].chapterId = 'main.c02';
    expect(validateManifest(c).join(' ')).toMatch(/earlier chapter/);
  });

  it('keeps blocks atomic: a verse is on one page only', () => {
    const m = clone();
    m.blocks['main.b001'] = { id: 'main.b001', kind: 'verse', text: 'श्लोक' };
    m.pages[1].blocks.unshift('main.b001');
    expect(validateManifest(m).join(' ')).toMatch(/on both/);
  });

  it('reports overflow instead of clipping', () => {
    expect(detectOverflow(500, 600)).toEqual({ overflows: false, excess: 0 });
    expect(detectOverflow(640.2, 600)).toEqual({ overflows: true, excess: 41 });
  });
});

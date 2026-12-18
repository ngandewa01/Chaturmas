import { ancestorsOf, filterIndex, indexStatus, leavesOf, normalizeMarathi, resolveIndex, type IndexItem } from '@/content/bookIndex';
import { chooseIndex } from '@/content/activeIndex';
import { designFixtureIndex } from '@/content/indexFixture';
import { BOOK_MANIFEST, type BookManifest, type IndexNode } from '@/content/pageManifest';

// The test manifest has five pages with printed labels 1..5 (ids main.p001..main.p005).
const withIndex = (index: IndexNode[], pages = BOOK_MANIFEST.pages): BookManifest => ({ ...BOOK_MANIFEST, pages, index });
const NODES: IndexNode[] = [
  {
    id: 'a',
    title: 'चाचणी भाग',
    children: [
      { id: 'a#0', title: 'चाचणी एक', page: '1' },
      { id: 'a#1', title: 'चाचणी दोन', page: '1' },
      { id: 'a.s', title: 'चाचणी उपविभाग', children: [{ id: 'a#2', title: 'चाचणी तीन', page: '3' }, { id: 'a#3', title: 'चाचणी चार', page: '9' }, { id: 'a#4', title: 'चाचणी पाच' }] },
    ],
  },
  { id: 'b', title: 'दुसरा भाग', children: [{ id: 'b#0', title: 'चाचणी पाच', page: '5' }] },
];

describe('resolveIndex', () => {
  const items = resolveIndex(withIndex(NODES));
  it('keeps the source nesting and adds the stable page id for a printed page the app has', () => {
    expect(items.map((i) => i.id)).toEqual(['a', 'b']);
    expect(leavesOf(items).map((l) => [l.id, l.pageId])).toEqual([
      ['a#0', 'main.p001'], ['a#1', 'main.p001'], ['a#2', 'main.p003'], ['a#3', undefined], ['a#4', undefined], ['b#0', 'main.p005'],
    ]);
    expect(items[0].children![2].children).toHaveLength(3);
  });
  it('leaves an entry pending when its printed page is missing or more than one page carries that label', () => {
    const dup = BOOK_MANIFEST.pages.map((p, i) => (i === 1 ? { ...p, label: '1' } : p));
    const out = leavesOf(resolveIndex(withIndex(NODES, dup)));
    expect(out[0].pageId).toBeUndefined(); // "1" is on two pages: not guessed
    expect(out[2].pageId).toBe('main.p003');
  });
  it('is empty when the manifest has no index', () => {
    expect(resolveIndex(BOOK_MANIFEST)).toEqual([]);
  });
});

describe('indexStatus', () => {
  const manifest = withIndex(NODES);
  const items = resolveIndex(manifest);
  const none = new Set<string>();
  it('marks the entry holding the reading position as current, earlier ones done, later ones to do, unopenable ones pending', () => {
    const s = indexStatus(items, manifest, 'main.p004', none); // between a#2 (page 3) and b#0 (page 5)
    expect(Object.fromEntries(s.state)).toEqual({ 'a#0': 'done', 'a#1': 'done', 'a#2': 'current', 'a#3': 'pending', 'a#4': 'pending', 'b#0': 'todo' });
    expect(s.current?.id).toBe('a#2');
  });
  it('gives each group the share of its openable entries already passed', () => {
    const s = indexStatus(items, manifest, 'main.p004', none);
    expect(s.progress.get('a')).toBeCloseTo(2 / 3);
    expect(s.progress.get('a.s')).toBe(0);
    expect(s.progress.get('b')).toBe(0);
    expect(indexStatus(items, manifest, 'main.p005', none).progress.get('a')).toBe(1);
  });
  it('has nothing current before the first entry or without a saved position', () => {
    expect(indexStatus(items, manifest, null, none).current).toBeNull();
    expect(indexStatus(items, manifest, 'nope', none).state.get('a#0')).toBe('todo');
  });
  it('shows a bookmark on the entry whose span holds the bookmarked page, and on its groups', () => {
    const s = indexStatus(items, manifest, null, new Set(['main.p004']));
    expect([...s.bookmarked].sort()).toEqual(['a', 'a#2', 'a.s']);
    expect(indexStatus(items, manifest, null, new Set(['main.p005'])).bookmarked.has('b#0')).toBe(true);
  });
});

describe('search', () => {
  const items = resolveIndex(withIndex(NODES));
  it('returns everything for an empty query', () => {
    expect(filterIndex(items, '  ').matches).toBe(6);
  });
  it('finds entries by their Marathi title and keeps the parts they sit in', () => {
    const r = filterIndex(items, 'तीन');
    expect(r.matches).toBe(1);
    expect(r.items[0].id).toBe('a');
    expect(r.items[0].children![0].id).toBe('a.s');
    expect(leavesOf(r.items).map((l) => l.id)).toEqual(['a#2']);
  });
  it('keeps everything under a part or section whose own title matches', () => {
    expect(leavesOf(filterIndex(items, 'उपविभाग').items).map((l) => l.id)).toEqual(['a#2', 'a#3', 'a#4']);
  });
  it('matches the same text in every Unicode form, ignoring joiners and extra spaces', () => {
    expect(normalizeMarathi('क\u0928\u093c')).toBe('क\u0928\u093c'.normalize('NFC'));
    expect(normalizeMarathi(' चाचणी \u200d  एक ')).toBe('चाचणी एक');
    expect(filterIndex(items, 'चाचणी\u200c   एक').matches).toBe(1);
  });
  it('finds nothing for text that is not in any title', () => {
    expect(filterIndex(items, 'xyz').matches).toBe(0);
  });
});

it('finds the parts and sections an entry sits in, outermost first', () => {
  const items = resolveIndex(withIndex(NODES));
  expect(ancestorsOf(items, 'a#2')).toEqual(['a', 'a.s']);
  expect(ancestorsOf(items, 'b#0')).toEqual(['b']);
  expect(ancestorsOf(items, 'zzz')).toBeNull();
});

describe('the design fixture', () => {
  it('is never the default: only the flag "1" selects it, otherwise the book\'s own index is used', () => {
    expect(chooseIndex(BOOK_MANIFEST, undefined).fixture).toBe(false);
    expect(chooseIndex(BOOK_MANIFEST, '0').fixture).toBe(false);
    expect(chooseIndex(BOOK_MANIFEST, undefined).items).toEqual([]); // the test source has no index of its own
    expect(chooseIndex(BOOK_MANIFEST, '1').fixture).toBe(true);
  });
  it('is plainly marked as samples, has several parts and nesting, and only opens pages the manifest has', () => {
    const items = designFixtureIndex(BOOK_MANIFEST);
    expect(items.length).toBeGreaterThan(1);
    const all: IndexItem[] = [];
    const walk = (i: IndexItem) => (all.push(i), i.children?.forEach(walk));
    items.forEach(walk);
    expect(all.every((i) => i.title.startsWith('[नमुना]'))).toBe(true);
    expect(all.every((i) => i.id.startsWith('fixture.'))).toBe(true);
    expect(ancestorsOf(items, 'fixture.e3')).toHaveLength(3);
    const ids = new Set(BOOK_MANIFEST.pages.map((p) => p.id));
    expect(leavesOf(items).filter((l) => l.pageId).every((l) => ids.has(l.pageId as string))).toBe(true);
    expect(leavesOf(items).some((l) => !l.pageId)).toBe(true);
  });
});

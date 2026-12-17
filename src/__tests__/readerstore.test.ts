import { BOOK_MANIFEST, type BookManifest } from '@/content/pageManifest';
import { CORRUPT_KEY, ReaderRepo, STORE_KEY, emptyStore, migrateBook, parseStore, type KeyValueStore, type StoredBook } from '@/persistence/readerStore';

const P = BOOK_MANIFEST.pages.map((p) => p.id); // main.p001 .. main.p005

function memory(initial?: string) {
  const mem = new Map<string, string>();
  if (initial !== undefined) mem.set(STORE_KEY, initial);
  const kv: KeyValueStore & { fail: boolean; failRead: boolean; writes: number; delay: number } = {
    fail: false,
    failRead: false,
    writes: 0,
    delay: 0,
    async getItem(k) {
      if (kv.failRead) throw new Error('read');
      return mem.get(k) ?? null;
    },
    async setItem(k, v) {
      if (kv.delay) await new Promise((r) => setTimeout(r, kv.delay));
      if (kv.fail) throw new Error('write');
      kv.writes += 1;
      mem.set(k, v);
    },
  };
  return { kv, mem };
}
const repoOn = (kv: KeyValueStore, manifest: BookManifest = BOOK_MANIFEST, now = () => 1000) => new ReaderRepo(kv, manifest, 'main', now, 5);
const loaded = async (kv: KeyValueStore, manifest?: BookManifest) => {
  const r = repoOn(kv, manifest);
  await r.load();
  return r;
};
const revised = (replacedBy: Record<string, string[]>, revision = 3): BookManifest => ({ ...BOOK_MANIFEST, revision, replacedBy });
const stored = (b: Partial<StoredBook>) => JSON.stringify({ version: 1, books: { main: { revision: 2, seq: 9, bookmarks: [], position: null, ...b } } });
const mark = (uid: string, pageId: string) => ({ uid, pageId, createdAt: 1 });

describe('bookmarks', () => {
  it('adds, removes and restores them after a restart', async () => {
    const { kv } = memory();
    const a = await loaded(kv);
    expect(a.toggleBookmark(P[3])).toBe(true);
    a.toggleBookmark(P[1]);
    expect(a.bookmarks().map((b) => b.pageId)).toEqual([P[1], P[3]]); // newest first
    a.toggleBookmark(P[3]);
    await a.flush();
    const b = await loaded(kv); // a restart
    expect(b.bookmarks().map((x) => x.pageId)).toEqual([P[1]]);
    expect(b.isBookmarked(P[3])).toBe(false);
  });

  it('keeps several bookmarks independent, one per page, with stable unique ids', async () => {
    const { kv } = memory();
    const r = await loaded(kv);
    r.toggleBookmark(P[0]);
    r.toggleBookmark(P[2]);
    r.toggleBookmark(P[4]);
    r.toggleBookmark(P[2]);
    r.toggleBookmark(P[2]); // off then on again: a new bookmark, never a duplicate
    const ids = r.bookmarks().map((b) => b.uid);
    expect(new Set(ids).size).toBe(3);
    expect(r.bookmarks().filter((b) => b.pageId === P[2])).toHaveLength(1);
  });

  it('ignores unknown page ids and writes nothing for them', async () => {
    const { kv } = memory();
    const r = await loaded(kv);
    expect(r.toggleBookmark('main.p999')).toBe(false);
    r.setPosition('nope');
    await r.flush();
    expect(r.bookmarks()).toEqual([]);
    expect(kv.writes).toBe(0);
  });

  it('survives a storage write failure, keeps its state and saves on the next change', async () => {
    const { kv, mem } = memory();
    const r = await loaded(kv);
    kv.fail = true;
    expect(() => r.toggleBookmark(P[0])).not.toThrow();
    await r.flush();
    expect(r.isBookmarked(P[0])).toBe(true);
    expect(r.lastError).toBeTruthy();
    kv.fail = false;
    r.toggleBookmark(P[1]);
    await r.flush();
    expect(r.lastError).toBeNull();
    expect(JSON.parse(mem.get(STORE_KEY) as string).books.main.bookmarks).toHaveLength(2);
  });

  it('never lets a slower earlier write replace a newer one', async () => {
    const { kv, mem } = memory();
    const r = await loaded(kv);
    kv.delay = 20;
    r.toggleBookmark(P[0]);
    r.toggleBookmark(P[1]);
    r.toggleBookmark(P[2]);
    await r.flush();
    expect(JSON.parse(mem.get(STORE_KEY) as string).books.main.bookmarks.map((b: { pageId: string }) => b.pageId)).toEqual([P[2], P[1], P[0]]);
  });

  it('ignores a toggle made before the saved data has loaded', () => {
    const r = repoOn(memory().kv);
    expect(r.toggleBookmark(P[0])).toBe(false);
    expect(r.bookmarks()).toEqual([]);
  });
});

describe('reading position', () => {
  it('starts on the first page the first time', async () => {
    expect((await loaded(memory().kv)).initialPage()).toBe(0);
  });

  it('saves and restores the last page', async () => {
    const { kv } = memory();
    const a = await loaded(kv);
    a.setPosition(P[3]);
    await a.flush();
    expect((await loaded(kv)).initialPage()).toBe(3);
  });

  it('opens on the first page when the saved page is not in the book', async () => {
    const { kv } = memory(stored({ revision: 2, position: { pageId: 'main.gone', at: 1, revision: 2 } }));
    expect((await loaded(kv)).initialPage()).toBe(0);
  });

  it('writes once after rapid navigation, and the final page wins', async () => {
    const { kv, mem } = memory();
    const r = await loaded(kv);
    for (const id of [P[1], P[2], P[3], P[4], P[3]]) r.setPosition(id);
    await new Promise((res) => setTimeout(res, 30));
    await r.flush();
    expect(kv.writes).toBe(1);
    expect(JSON.parse(mem.get(STORE_KEY) as string).books.main.position.pageId).toBe(P[3]);
  });

  it('flush saves a pending position at once (background or close) and is harmless when nothing is pending', async () => {
    const { kv, mem } = memory();
    const r = await loaded(kv);
    r.setPosition(P[2]);
    expect(kv.writes).toBe(0);
    await r.flush();
    expect(kv.writes).toBe(1);
    await r.flush();
    expect(kv.writes).toBe(1);
    expect(JSON.parse(mem.get(STORE_KEY) as string).books.main.position.pageId).toBe(P[2]);
  });

  it('does not rewrite when the page is unchanged', async () => {
    const { kv } = memory();
    const r = await loaded(kv);
    r.setPosition(P[1]);
    await r.flush();
    r.setPosition(P[1]);
    await r.flush();
    expect(kv.writes).toBe(1);
  });
});

describe('recovery', () => {
  it('starts empty on corrupted data and keeps a copy of it', async () => {
    const { kv, mem } = memory('{not json');
    const r = await loaded(kv);
    expect(r.bookmarks()).toEqual([]);
    expect(mem.get(CORRUPT_KEY)).toBe('{not json');
  });

  it('drops only the unreadable parts of a damaged store', () => {
    const raw = JSON.stringify({ version: 1, books: { main: { revision: 2, seq: 1, bookmarks: [mark('a', P[0]), { uid: 5 }, 'x', mark('a', P[1])], position: { pageId: 3 } } } });
    const { store, status } = parseStore(raw);
    expect(status).toBe('ok');
    expect(store.books.main.bookmarks.map((b) => b.pageId)).toEqual([P[0]]);
    expect(store.books.main.position).toBeNull();
  });

  it('does not write over data it could not read', async () => {
    const { kv } = memory(stored({ bookmarks: [mark('a', P[0])] }));
    kv.failRead = true;
    const r = await loaded(kv);
    r.toggleBookmark(P[1]);
    await r.flush();
    expect(kv.writes).toBe(0);
    expect(r.isBookmarked(P[1])).toBe(true); // still works this session
  });

  it('reads nothing from, and writes nothing over, data from a newer schema', async () => {
    const newer = JSON.stringify({ version: 2, books: {} });
    const { kv, mem } = memory(newer);
    const r = await loaded(kv);
    r.toggleBookmark(P[0]);
    await r.flush();
    expect(mem.get(STORE_KEY)).toBe(newer);
  });

  it('reads an empty or missing store as empty', () => {
    expect(parseStore(null)).toEqual({ store: emptyStore(), status: 'empty' });
    expect(parseStore('[]').status).toBe('corrupt');
  });
});

describe('revision migration', () => {
  const book = (b: Partial<StoredBook>): StoredBook => ({ revision: 2, seq: 9, bookmarks: [], position: null, ...b });

  it('leaves unchanged ids alone and does not write', async () => {
    const { kv } = memory(stored({ revision: 2, bookmarks: [mark('a', P[1])], position: { pageId: P[2], at: 1, revision: 2 } }));
    const r = await loaded(kv);
    expect(r.bookmarks().map((b) => b.pageId)).toEqual([P[1]]);
    expect(kv.writes).toBe(0);
  });

  it('moves a renamed page, keeping the bookmark uid and the position', async () => {
    const m = revised({ 'main.old2': [P[1]] });
    const { book: out, changed } = migrateBook(book({ bookmarks: [mark('keep', 'main.old2')], position: { pageId: 'main.old2', at: 7, revision: 2 } }), m);
    expect(changed).toBe(true);
    expect(out.bookmarks).toEqual([{ uid: 'keep', pageId: P[1], createdAt: 1 }]);
    expect(out.position).toEqual({ pageId: P[1], at: 7, revision: 3 });
    expect(out.revision).toBe(3);
  });

  it('merges pages: bookmarks on two old pages become one on the new page', () => {
    const m = revised({ 'main.old1': [P[0]], 'main.old2': [P[0]] });
    const { book: out } = migrateBook(book({ bookmarks: [mark('n', 'main.old2'), mark('o', 'main.old1')] }), m);
    expect(out.bookmarks.filter((b) => b.pageId)).toEqual([{ uid: 'n', pageId: P[0], createdAt: 1 }]);
  });

  it('does not choose for a split: the bookmark is kept unresolved with its candidates, the position is dropped', () => {
    const m = revised({ 'main.old3': [P[2], P[3]] });
    const { book: out } = migrateBook(book({ bookmarks: [mark('s', 'main.old3')], position: { pageId: 'main.old3', at: 1, revision: 2 } }), m);
    expect(out.bookmarks).toEqual([{ uid: 's', pageId: null, createdAt: 1, unresolved: { from: 'main.old3', candidates: [P[2], P[3]] } }]);
    expect(out.position).toBeNull();
  });

  it('keeps a bookmark on a removed page as unresolved with no candidates (never silently deleted)', () => {
    const { book: out } = migrateBook(book({ bookmarks: [mark('r', 'main.old9')] }), revised({}));
    expect(out.bookmarks[0]).toEqual({ uid: 'r', pageId: null, createdAt: 1, unresolved: { from: 'main.old9', candidates: [] } });
  });

  it('is idempotent: a second pass changes nothing, and a restart does not migrate again', async () => {
    const m = revised({ 'main.old2': [P[1]], 'main.old3': [P[2], P[3]] });
    const first = migrateBook(book({ bookmarks: [mark('a', 'main.old2'), mark('b', 'main.old3')] }), m);
    const second = migrateBook(first.book, m);
    expect(second.changed).toBe(false);
    expect(second.book).toEqual(first.book);

    const { kv } = memory(stored({ revision: 2, bookmarks: [mark('a', 'main.old2')] }));
    await loaded(kv, m);
    const writes = kv.writes;
    await loaded(kv, m);
    expect(kv.writes).toBe(writes);
  });

  it('resolves an unresolved bookmark later, when a revision names its destination', () => {
    const split = revised({ 'main.old3': [P[2], P[3]] }, 3);
    const first = migrateBook(book({ bookmarks: [mark('s', 'main.old3')] }), split).book;
    const later = revised({ 'main.old3': [P[3]] }, 4);
    expect(migrateBook(first, later).book.bookmarks).toEqual([{ uid: 's', pageId: P[3], createdAt: 1 }]);
  });

  it('survives a migration failure and keeps the stored data', async () => {
    const bad = { ...BOOK_MANIFEST, revision: 3 } as BookManifest;
    Object.defineProperty(bad, 'replacedBy', { get: () => { throw new Error('boom'); } });
    const { kv } = memory(stored({ revision: 2, bookmarks: [mark('a', 'main.old2')] }));
    const r = await loaded(kv, bad);
    expect(r.lastError).toBeTruthy();
    expect(kv.writes).toBe(0);
    expect(r.isLoaded()).toBe(true);
  });
});

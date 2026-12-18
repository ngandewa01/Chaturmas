import type { BookManifest } from '@/content/pageManifest';
import { resolveBookmark } from '@/content/bookmarkMigration';

/** The smallest key-value store the app needs. AsyncStorage satisfies it; tests pass a fake. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const STORE_KEY = 'chaturmas.reader';
export const CORRUPT_KEY = 'chaturmas.reader.corrupt';
export const SCHEMA_VERSION = 1;

/**
 * A bookmark as stored. It names a page by stable id; no page content is stored. A bookmark whose page was
 * split or removed by a later revision keeps its record with `pageId: null` and `unresolved`, so nothing is lost
 * and the user (or a later revision that maps the old id) can resolve it.
 */
export interface StoredBookmark {
  uid: string; // stable for the life of the bookmark, kept when its page id changes
  pageId: string | null;
  createdAt: number;
  unresolved?: { from: string; candidates: string[] }; // candidates empty: the page was removed
}
export interface StoredPosition {
  pageId: string;
  at: number;
  revision: number | null; // the book revision the page id was valid for
}
export interface StoredBook {
  revision: number | null; // the revision the stored ids have been migrated to
  seq: number; // source of the next bookmark uid
  bookmarks: StoredBookmark[]; // newest first
  position: StoredPosition | null;
}
export interface StoreData {
  version: typeof SCHEMA_VERSION;
  books: Record<string, StoredBook>;
}

export const emptyBook = (): StoredBook => ({ revision: null, seq: 0, bookmarks: [], position: null });
export const emptyStore = (): StoreData => ({ version: SCHEMA_VERSION, books: {} });

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function cleanBookmark(v: unknown): StoredBookmark | null {
  if (!isObj(v) || !isStr(v.uid) || !isNum(v.createdAt)) return null;
  if (isStr(v.pageId)) return { uid: v.uid, pageId: v.pageId, createdAt: v.createdAt };
  const u = v.unresolved;
  if (isObj(u) && isStr(u.from)) {
    const candidates = Array.isArray(u.candidates) ? u.candidates.filter(isStr) : [];
    return { uid: v.uid, pageId: null, createdAt: v.createdAt, unresolved: { from: u.from, candidates } };
  }
  return null;
}

function cleanBook(v: unknown): StoredBook {
  if (!isObj(v)) return emptyBook();
  const seen = new Set<string>();
  const bookmarks: StoredBookmark[] = [];
  for (const raw of Array.isArray(v.bookmarks) ? v.bookmarks : []) {
    const b = cleanBookmark(raw);
    if (!b || seen.has(b.uid)) continue; // drop only what is unreadable
    seen.add(b.uid);
    bookmarks.push(b);
  }
  const p = v.position;
  const position = isObj(p) && isStr(p.pageId) && isNum(p.at) ? { pageId: p.pageId, at: p.at, revision: isNum(p.revision) ? p.revision : null } : null;
  const seq = isNum(v.seq) ? Math.max(0, Math.floor(v.seq)) : 0;
  return { revision: isNum(v.revision) ? v.revision : null, seq: Math.max(seq, bookmarks.length), bookmarks, position };
}

export type ParseResult = { store: StoreData; status: 'empty' | 'ok' | 'corrupt' | 'newer' };

/** Reads stored text. Never throws. Unreadable text gives an empty store and status 'corrupt' so the caller can keep a copy. */
export function parseStore(raw: string | null): ParseResult {
  if (raw == null) return { store: emptyStore(), status: 'empty' };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { store: emptyStore(), status: 'corrupt' };
  }
  if (!isObj(data) || !isNum(data.version) || !isObj(data.books)) return { store: emptyStore(), status: 'corrupt' };
  // Written by a newer app version: read nothing from it and write nothing over it.
  if (data.version > SCHEMA_VERSION) return { store: emptyStore(), status: 'newer' };
  const books: Record<string, StoredBook> = {};
  for (const [id, b] of Object.entries(data.books)) books[id] = cleanBook(b);
  return { store: { version: SCHEMA_VERSION, books }, status: 'ok' };
}

/**
 * Brings one book's stored ids up to the manifest's revision with the rules in bookmarkMigration.ts. Pure and
 * idempotent: it does nothing when the book is already at this revision, and a second run changes nothing.
 * Reading position: kept or moved when the rule is clear; on a split or a removal it is dropped, so the reader
 * opens on the first page rather than a page the book does not say it became.
 */
export function migrateBook(book: StoredBook, manifest: BookManifest): { book: StoredBook; changed: boolean } {
  const revision = manifest.revision ?? null;
  if (book.revision === revision && book.bookmarks.every((b) => b.pageId === null || manifest.pages.some((p) => p.id === b.pageId))) {
    return { book, changed: false };
  }
  if (book.bookmarks.length === 0 && !book.position) return { book: { ...book, revision }, changed: false }; // nothing to move; no write
  const seen = new Set<string>();
  const bookmarks: StoredBookmark[] = [];
  for (const b of book.bookmarks) {
    const r = resolveBookmark(manifest, b.pageId ?? b.unresolved?.from ?? '');
    if (r.status === 'kept' || r.status === 'moved') {
      if (seen.has(r.pageId)) continue; // two bookmarks merged onto one page: keep the first (newest)
      seen.add(r.pageId);
      bookmarks.push({ uid: b.uid, pageId: r.pageId, createdAt: b.createdAt });
    } else {
      bookmarks.push({ uid: b.uid, pageId: null, createdAt: b.createdAt, unresolved: { from: r.from, candidates: r.status === 'ambiguous' ? r.candidates : [] } });
    }
  }
  let position: StoredPosition | null = null;
  if (book.position) {
    const r = resolveBookmark(manifest, book.position.pageId);
    if (r.status === 'kept' || r.status === 'moved') position = { pageId: r.pageId, at: book.position.at, revision };
  }
  return { book: { ...book, revision, bookmarks, position }, changed: true };
}

export type Listener = () => void;

/**
 * Bookmarks and reading position for one book, in memory with asynchronous saving. State changes at once; saving
 * is serialised and always writes the latest state, so a slow earlier write can never replace a newer one.
 * Position saves are debounced; `flush` saves now. A storage failure is remembered and retried on the next
 * change and never thrown. If the stored data could not be read, nothing is written over it.
 */
export class ReaderRepo {
  private data: StoreData = emptyStore();
  private queue: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private writable = true;
  private loaded = false;
  private listeners = new Set<Listener>();
  lastError: unknown = null;

  constructor(
    private kv: KeyValueStore,
    private manifest: BookManifest,
    private bookId: string,
    private now: () => number = Date.now,
    private debounceMs = 500,
  ) {}

  subscribe(l: Listener) {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  }
  private emit() {
    this.listeners.forEach((l) => l());
  }

  private get book(): StoredBook {
    return this.data.books[this.bookId] ?? emptyBook();
  }
  private put(book: StoredBook) {
    this.data = { ...this.data, books: { ...this.data.books, [this.bookId]: book } };
  }
  private valid(pageId: string) {
    return this.manifest.pages.some((p) => p.id === pageId);
  }

  isLoaded() {
    return this.loaded;
  }

  /** Reads, repairs and migrates the stored data. Safe to call once at start; never throws. */
  async load(): Promise<void> {
    let raw: string | null = null;
    try {
      raw = await this.kv.getItem(STORE_KEY);
    } catch (e) {
      this.lastError = e;
      this.writable = false; // the data may exist but could not be read: do not overwrite it
    }
    const { store, status } = parseStore(raw);
    if (status === 'corrupt') await this.keepCopy(raw);
    if (status === 'newer') this.writable = false;
    this.data = store;
    try {
      const { book, changed } = migrateBook(this.book, this.manifest);
      if (changed) {
        this.put(book);
        this.dirty = true;
      }
    } catch (e) {
      this.lastError = e; // keep the stored ids as they are; they are retried next launch
    }
    this.loaded = true;
    this.emit();
    if (this.dirty) await this.save();
  }

  private async keepCopy(raw: string | null) {
    try {
      if (raw != null) await this.kv.setItem(CORRUPT_KEY, raw);
    } catch (e) {
      this.lastError = e;
    }
  }

  /** Bookmarks that point at a page, newest first. */
  bookmarks(): StoredBookmark[] {
    return this.book.bookmarks.filter((b) => b.pageId !== null);
  }
  /** Bookmarks whose page was split or removed by a revision: kept, not shown as pages. */
  unresolved(): StoredBookmark[] {
    return this.book.bookmarks.filter((b) => b.pageId === null);
  }
  isBookmarked(pageId: string) {
    return this.book.bookmarks.some((b) => b.pageId === pageId);
  }

  /** Adds or removes the bookmark for a page. Unknown page ids are ignored. Returns whether the page is now bookmarked. */
  toggleBookmark(pageId: string): boolean {
    if (!this.loaded || !this.valid(pageId)) return this.isBookmarked(pageId);
    const b = this.book;
    const had = b.bookmarks.some((x) => x.pageId === pageId);
    const seq = had ? b.seq : b.seq + 1;
    this.put({
      ...b,
      seq,
      bookmarks: had ? b.bookmarks.filter((x) => x.pageId !== pageId) : [{ uid: `bm${seq}`, pageId, createdAt: this.now() }, ...b.bookmarks],
    });
    this.dirty = true;
    this.emit();
    void this.save();
    return !had;
  }

  /** The page to open on: the saved one if the book still has it, otherwise the first page. */
  initialPage(): number {
    const id = this.book.position?.pageId;
    const i = id ? this.manifest.pages.findIndex((p) => p.id === id) : -1;
    return i < 0 ? 0 : i;
  }

  /** The saved reading position as a page id, or null when none is saved (or its page is gone). */
  positionPageId(): string | null {
    const id = this.book.position?.pageId;
    return id && this.valid(id) ? id : null;
  }

  /** Remembers the page the reader landed on. Saved after a short pause, so rapid turns write once. */
  setPosition(pageId: string) {
    if (!this.loaded || !this.valid(pageId) || this.book.position?.pageId === pageId) return;
    this.put({ ...this.book, position: { pageId, at: this.now(), revision: this.manifest.revision ?? null } });
    this.dirty = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.save();
    }, this.debounceMs);
  }

  /** Saves any pending change now (app going to the background, reader closing). */
  flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    return this.dirty ? this.save() : this.queue;
  }

  private save(): Promise<void> {
    this.queue = this.queue.then(async () => {
      if (!this.dirty || !this.writable) return;
      this.dirty = false;
      try {
        await this.kv.setItem(STORE_KEY, JSON.stringify(this.data)); // the latest state at write time
        this.lastError = null;
      } catch (e) {
        this.lastError = e;
        this.dirty = true; // try again at the next change or flush
      }
    });
    return this.queue;
  }
}

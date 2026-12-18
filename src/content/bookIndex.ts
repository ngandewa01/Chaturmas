import type { BookManifest, IndexNode } from './pageManifest';

/**
 * The printed index as the index screen uses it. It is derived from the one book manifest (manifest.index for the
 * entries, manifest.pages for where they open); nothing here is a second copy of the book's content.
 */
export interface IndexItem {
  id: string;
  title: string;
  /** The page number as printed. */
  page?: string;
  /** The reader page that starts at that printed number, when it has been added. An entry without one is pending. */
  pageId?: string;
  /** Present for a part or section; absent for an entry. */
  children?: IndexItem[];
}

/**
 * Adds to each entry the page of the app whose printed label equals the entry's printed page. A label that more than one
 * page carries is ambiguous, so it is left pending rather than guessed.
 */
export function resolveIndex(manifest: BookManifest): IndexItem[] {
  const count = new Map<string, number>();
  for (const p of manifest.pages) if (p.label) count.set(p.label, (count.get(p.label) ?? 0) + 1);
  const byLabel = new Map(manifest.pages.filter((p) => p.label && count.get(p.label) === 1).map((p) => [p.label as string, p.id]));
  const walk = (n: IndexNode): IndexItem => ({
    id: n.id,
    title: n.title,
    ...(n.page ? { page: n.page } : {}),
    ...(n.page && byLabel.has(n.page) ? { pageId: byLabel.get(n.page) } : {}),
    ...(n.children ? { children: n.children.map(walk) } : {}),
  });
  return (manifest.index ?? []).map(walk);
}

export const isGroup = (i: IndexItem) => i.children !== undefined;

/** The entries (not the parts or sections), in order. */
export function leavesOf(items: IndexItem[]): IndexItem[] {
  return items.flatMap((i) => (i.children ? leavesOf(i.children) : [i]));
}

/** The ids of the parts and sections that contain the entry, outermost first; null when it is not in the tree. */
export function ancestorsOf(items: IndexItem[], id: string, trail: string[] = []): string[] | null {
  for (const i of items) {
    if (i.id === id) return trail;
    if (i.children) {
      const found = ancestorsOf(i.children, id, [...trail, i.id]);
      if (found) return found;
    }
  }
  return null;
}

/** 'pending': the entry's page is not in the app yet. */
export type EntryState = 'done' | 'current' | 'todo' | 'pending';

export interface IndexStatus {
  state: Map<string, EntryState>;
  /** Entries and groups with a bookmarked page in their span. */
  bookmarked: Set<string>;
  /** For a group: the share of its openable entries that come before the reading position (0 to 1); absent when none can be opened. */
  progress: Map<string, number>;
  /** The entry the reading position is in: the last openable entry that starts at or before it. */
  current: IndexItem | null;
}

/**
 * Where the reader is and what is bookmarked, laid over the index. Progress is by position only: the app keeps the page
 * the reader is on, not a record of every page read, so an entry is "done" when the position is past its start and a
 * later entry has begun. An entry spans from its own page up to the next entry that starts on a later page.
 */
export function indexStatus(items: IndexItem[], manifest: BookManifest, currentPageId: string | null, bookmarkedPageIds: ReadonlySet<string>): IndexStatus {
  const at = new Map(manifest.pages.map((p, i) => [p.id, i]));
  const here = currentPageId !== null ? at.get(currentPageId) ?? -1 : -1;
  const leaves = leavesOf(items);
  const open = leaves.filter((l) => l.pageId !== undefined && at.has(l.pageId));
  const start = (l: IndexItem) => at.get(l.pageId as string) as number;
  const bookmarks = [...bookmarkedPageIds].map((id) => at.get(id)).filter((i): i is number => i !== undefined);

  let currentAt = -1;
  open.forEach((l, i) => {
    if (here >= 0 && start(l) <= here) currentAt = i;
  });

  const state = new Map<string, EntryState>();
  const bookmarked = new Set<string>();
  const current = currentAt >= 0 ? open[currentAt] : null;
  open.forEach((l, i) => {
    state.set(l.id, i < currentAt ? 'done' : i === currentAt ? 'current' : 'todo');
    const next = open.slice(i + 1).find((o) => start(o) > start(l));
    const end = next ? start(next) : manifest.pages.length;
    if (bookmarks.some((b) => b >= start(l) && b < end)) bookmarked.add(l.id);
  });
  for (const l of leaves) if (!state.has(l.id)) state.set(l.id, 'pending');

  const progress = new Map<string, number>();
  const walk = (i: IndexItem) => {
    if (!i.children) return;
    i.children.forEach(walk);
    const own = leavesOf(i.children);
    const openable = own.filter((l) => state.get(l.id) !== 'pending');
    if (openable.length > 0) progress.set(i.id, openable.filter((l) => state.get(l.id) === 'done').length / openable.length);
    if (own.some((l) => bookmarked.has(l.id))) bookmarked.add(i.id);
  };
  items.forEach(walk);
  return { state, bookmarked, progress, current };
}

/** Normal form for comparing Marathi text: composed Unicode, no joiners, one space between words. */
export const normalizeMarathi = (s: string) => s.normalize('NFC').replace(/[\u200c\u200d]/g, '').replace(/\s+/g, ' ').trim();

/**
 * The entries whose title contains the query (compared in normal form), each with its parts and sections kept so the
 * result still shows where it sits. A part or section whose own title matches keeps everything under it.
 */
export function filterIndex(items: IndexItem[], query: string): { items: IndexItem[]; matches: number } {
  const q = normalizeMarathi(query);
  if (q === '') return { items, matches: leavesOf(items).length };
  const has = (t: string) => normalizeMarathi(t).includes(q);
  const walk = (i: IndexItem): IndexItem | null => {
    if (!i.children) return has(i.title) ? i : null;
    if (has(i.title)) return i;
    const kids = i.children.map(walk).filter((k): k is IndexItem => k !== null);
    return kids.length > 0 ? { ...i, children: kids } : null;
  };
  const out = items.map(walk).filter((i): i is IndexItem => i !== null);
  return { items: out, matches: leavesOf(out).length };
}

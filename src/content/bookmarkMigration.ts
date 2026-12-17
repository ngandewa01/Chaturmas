import type { BookManifest } from './pageManifest';

/**
 * What happens to a bookmark made on an earlier revision, when the book's pages have changed. Page ids are
 * authored; a changed page names the old ids it replaces (`replaces`). The rules are deterministic and a
 * bookmark is never moved to a page the book does not clearly say it became:
 *
 *   old id is still a page            -> kept   (also when a page was split but kept its own id)
 *   one new page replaces it          -> moved  (a rename, or several old pages merged into that one page)
 *   several new pages replace it      -> ambiguous: a split. Nothing is chosen; the candidates are returned
 *   no page has it or replaces it     -> removed
 */
export type BookmarkResolution =
  | { status: 'kept'; pageId: string }
  | { status: 'moved'; pageId: string; from: string }
  | { status: 'ambiguous'; candidates: string[]; from: string }
  | { status: 'removed'; from: string };

export function resolveBookmark(manifest: BookManifest, oldId: string): BookmarkResolution {
  if (manifest.pages.some((p) => p.id === oldId)) return { status: 'kept', pageId: oldId };
  const next = manifest.replacedBy?.[oldId] ?? [];
  if (next.length === 1) return { status: 'moved', pageId: next[0], from: oldId };
  if (next.length > 1) return { status: 'ambiguous', candidates: [...next], from: oldId };
  return { status: 'removed', from: oldId };
}

/** Resolves a list of stored bookmark ids in one go, in their original order, ready to show the user what changed. */
export function migrateBookmarks(manifest: BookManifest, ids: string[]) {
  const results = ids.map((id) => resolveBookmark(manifest, id));
  return {
    results,
    /** The ids to keep, after moving: unique, in order. Ambiguous and removed bookmarks are not in here. */
    ids: [...new Set(results.flatMap((r) => (r.status === 'kept' || r.status === 'moved' ? [r.pageId] : [])))],
    needsChoice: results.filter((r) => r.status === 'ambiguous'),
    removed: results.filter((r) => r.status === 'removed'),
  };
}

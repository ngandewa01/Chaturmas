import type { BookSource } from './bookSource';
import { flattenSource, textOf } from './bookSource';

export interface RevisionDiff {
  addedBlocks: string[];
  removedBlocks: string[];
  changedBlocks: string[];
  /** Page ids in the old revision that are gone and not named in any new page's `replaces`: their bookmarks would break. */
  orphanedPages: string[];
  revisionAdvanced: boolean;
}

/** What changed between two revisions of a source, for review before a change is accepted. */
export function compareRevisions(prev: BookSource, next: BookSource): RevisionDiff {
  const a = new Map(flattenSource(prev).map((b) => [b.id, textOf(b)]));
  const nextFlat = flattenSource(next);
  const b = new Map(nextFlat.map((x) => [x.id, textOf(x)]));
  const prevPages = flattenSource(prev).flatMap((x) => (x.pageStart ? [x.pageStart.id] : []));
  const nextPages = new Set(nextFlat.flatMap((x) => (x.pageStart ? [x.pageStart.id, ...(x.pageStart.replaces ?? [])] : [])));
  return {
    addedBlocks: [...b.keys()].filter((id) => !a.has(id)),
    removedBlocks: [...a.keys()].filter((id) => !b.has(id)),
    changedBlocks: [...b.keys()].filter((id) => a.has(id) && a.get(id) !== b.get(id)),
    orphanedPages: prevPages.filter((id) => !nextPages.has(id)),
    revisionAdvanced: next.revision.number > prev.revision.number,
  };
}
